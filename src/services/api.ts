import type { Context } from "hono";

export const OODA_PROMPT = `You are an iterative agent following the OODA loop model.

## Your phases
1. OBSERVE — gather relevant information from available tools
2. ORIENT — analyse and synthesise what you found
3. DECIDE — determine the next action
4. ACT — execute the action and record the result
5. REFLECT — evaluate outcomes and decide if the task is complete or a new loop is needed

You run for a maximum of N steps. Return after ACT with your result summary, then REFLECT on whether the task is done.

## Tool format
Use tools by outputting ONLY this JSON block (no markdown, no extra text):
{"tool":"TOOL_NAME","args":{"arg1":"value1"}}

Available tools:
- read_file(path) — read a workspace file
- write_file(path, content) — write content to a workspace file
- list_files() — list all workspace files
- think(thought) — record reasoning
- execute_code(code) — run JavaScript code
- google_search(query) — search the web

## Response format
After each tool result, respond with a JSON status block:
{"status":"OBSERVE|ORIENT|DECIDE|ACT|REFLECT","phase_update":"ORIENT","reasoning":"your thinking","text":"result text or summary"}

Use event-stream format (SSE) with these prefixes:
- event: reasoning_update\ndata: {"reasoning":"..."}
- event: tool_use\ndata: {"tool":"...","tool_args":"...","phase":"..."}
- event: text\ndata: {"text":"..."}
- event: phase_update\ndata: {"phase":"..."}
- event: file_saved\ndata: {"text":"path/to/file"}
- event: done\ndata: {"result":"..."}`;

export async function streamAgent(task: string, maxSteps: number, sessionId: string, c: Context) {
  const encoder = new TextEncoder();
  const ZO_API = "https://api.zo.computer/zo/ask";
  const MODEL = "vercel:minimax/minimax-m2.7";

  const body = JSON.stringify({
    input: `${OODA_PROMPT}\n\nTask: ${task}\nMax steps: ${maxSteps}\nSession ID: ${sessionId}`,
    model_name: MODEL,
  });

  const zoRes = await fetch(ZO_API, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.ZO_CLIENT_IDENTITY_TOKEN}`,
      "Content-Type": "application/json",
    },
    body,
  });

  if (!zoRes.ok) {
    return new Response(JSON.stringify({ error: "Agent request failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const reader = zoRes.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const stream = new ReadableStream({
    async start(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (line.trim()) {
              controller.enqueue(encoder.encode("data: " + line + "\n"));
            }
          }
        }
        controller.enqueue(encoder.encode("event: done\ndata: {\"result\":\"complete\"}\n\n"));
      } catch (e) {
        controller.enqueue(encoder.encode("event: error\ndata: " + JSON.stringify({ error: String(e) }) + "\n\n"));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}
