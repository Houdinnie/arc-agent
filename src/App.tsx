import { useState, useEffect, useRef } from "react";
import { IconPlayerPlay, IconSquare, IconRefresh } from "@tabler/icons-react";

interface Session { id: string; task: string; status: string; phase: string; step: number; reasoning: string[]; logs: LogEntry[]; files: string[]; }
interface LogEntry { phase: string; tool: string; text: string; ts: number }
interface AgentMessage { type: string; text?: string; reasoning?: string; tool?: string; tool_args?: string; phase?: string; }

const C = {
  bg: "#080808", bg2: "#0f0f0f", bg3: "#141414", border: "#1e1e1e", border2: "#2a2a2a",
  green: "#00e676", accent: "#00bcd4", red: "#ff5252", yellow: "#ffd740",
  textMain: "#e0e0e0", textMid: "#888888", textDim: "#444444",
  mono: "'IBM Plex Mono', 'Courier New', monospace",
};
const PHASES = ["OBSERVE", "ORIENT", "DECIDE", "ACT", "REFLECT"];

export default function App() {
  const [task, setTask] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [status, setStatus] = useState("idle");
  const [phase, setPhase] = useState("idle");
  const [step, setStep] = useState(0);
  const [maxSteps] = useState(20);
  const [reasoning, setReasoning] = useState<string[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [result, setResult] = useState("");
  const [fileCount, setFileCount] = useState(0);
  const [activeTab, setActiveTab] = useState<"log"|"files">("log");
  const [sessions, setSessions] = useState<Session[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { fetchSessions(); }, []);

  const fetchSessions = async () => {
    try {
      const res = await fetch("/api/sessions");
      if (res.ok) setSessions((await res.json()).reverse());
    } catch {}
  };

  const handleRun = async () => {
    if (!task.trim() || isRunning) return;
    setIsRunning(true); setStatus("running"); setPhase("OBSERVE");
    setStep(1); setReasoning([]); setLogs([]); setResult(""); setFileCount(0);
    abortRef.current = new AbortController();
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, maxSteps, sessionId: crypto.randomUUID() }),
        signal: abortRef.current.signal,
      });
      if (!res.ok) throw new Error("Agent request failed");
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim() || !line.startsWith("data:")) continue;
          try {
            const msg: AgentMessage = JSON.parse(line.slice(5));
            if (msg.type === "reasoning_update" && msg.reasoning) setReasoning(r => [...r, msg.reasoning!]);
            else if (msg.type === "tool_use" && msg.tool) setLogs(l => [...l, { phase: msg.phase || phase, tool: msg.tool, text: msg.tool_args || "", ts: Date.now() }]);
            else if (msg.type === "text" && msg.text) setResult(r => r + msg.text!);
            else if (msg.type === "phase_update" && msg.phase) { setPhase(msg.phase); setStep(s => s + 1); }
            else if (msg.type === "file_saved") setFileCount(c => c + 1);
          } catch {}
        }
      }
      setStatus("complete");
    } catch (e: any) {
      if (e.name !== "AbortError") { setStatus("error"); setResult("Error: " + e.message); }
    } finally { setIsRunning(false); fetchSessions(); }
  };

  const handleStop = () => { abortRef.current?.abort(); setIsRunning(false); setStatus("stopped"); };
  const handleReset = () => { setTask(""); setStatus("idle"); setPhase("idle"); setStep(0); setReasoning([]); setLogs([]); setResult(""); setFileCount(0); };
  const phaseIdx = PHASES.indexOf(phase);
  const dots = PHASES.map((_, i) => i <= phaseIdx && phase !== "idle" ? "●" : "○").join(" ");

  return (
    <div style={{ background: C.bg, minHeight: "100vh", color: C.textMain, fontFamily: C.mono, padding: "40px 20px" }}>
      <div style={{ maxWidth: 860, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32 }}>
          <div>
            <h1 style={{ fontSize: 13, fontWeight: 400, letterSpacing: 4, margin: 0 }}>ARC AGENT</h1>
            <p style={{ fontSize: 10, color: C.textDim, letterSpacing: 3, margin: "6px 0 0" }}>AUTONOMOUS REASONING LOOP</p>
          </div>
          <select
            onChange={e => { const s = sessions.find(s => s.id === (e.target as HTMLSelectElement).value); if (s) { setTask(s.task); setStatus(s.status); setPhase(s.phase); setReasoning(s.reasoning); setLogs(s.logs); setFileCount(s.files.length); } }}
            style={{ background: C.bg2, border: "1px solid " + C.border2, color: C.textMid, fontFamily: C.mono, fontSize: 9, letterSpacing: 2, padding: "6px 10px", cursor: "pointer" }}
          >
            <option value="">— LOAD SESSION —</option>
            {sessions.map(s => <option key={s.id} value={s.id}>{s.task.slice(0, 40)} ({s.status})</option>)}
          </select>
        </div>

        <div style={{ background: C.bg2, border: "1px solid " + C.border, padding: "16px 20px", marginBottom: 20 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
            <span style={{ fontSize: 9, letterSpacing: 3, color: C.textMid }}>{PHASES.join(" → ")}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ fontSize: 10, color: dots.includes("●") ? C.green : C.textDim, letterSpacing: 2 }}>{dots}</span>
            <span style={{ fontSize: 10, color: C.textMid, letterSpacing: 2 }}>{phase !== "idle" ? "Phase: " + phase + " | Step " + step + "/" + maxSteps : "Ready"}</span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
          <div>
            <label style={{ display: "block", fontSize: 9, letterSpacing: 3, color: C.textDim, marginBottom: 8 }}>TASK</label>
            <textarea
              value={task}
              onChange={e => setTask(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !isRunning) { e.preventDefault(); handleRun(); } }}
              placeholder="Describe your task... (Enter to run, Shift+Enter for newline)"
              style={{ width: "100%", minHeight: 120, background: C.bg2, border: "1px solid " + C.border, color: C.textMain, fontFamily: C.mono, fontSize: 11, padding: "12px 14px", resize: "vertical", outline: "none", lineHeight: 1.6 }}
            />
          </div>
          <div>
            <div style={{ display: "flex", gap: 0, marginBottom: 0 }}>
              {(["log", "files"] as const).map(t => (
                <button key={t} onClick={() => setActiveTab(t)} style={{ background: activeTab === t ? C.bg3 : "transparent", border: "1px solid " + (activeTab === t ? C.border2 : C.border), borderBottom: "none", color: activeTab === t ? C.textMain : C.textDim, fontFamily: C.mono, fontSize: 9, letterSpacing: 2, padding: "6px 16px", cursor: "pointer", marginBottom: -1 }}>{t.toUpperCase()}{t === "files" && fileCount > 0 ? " (" + fileCount + ")" : ""}</button>
              ))}
            </div>
            <div style={{ background: C.bg2, border: "1px solid " + C.border2, minHeight: 120, maxHeight: 200, overflow: "auto", padding: "12px 14px", fontSize: 10, lineHeight: 1.8 }}>
              {activeTab === "log" ? (
                logs.length === 0 && reasoning.length === 0 ? <span style={{ color: C.textDim }}>Output will appear here...</span> :
                <> {reasoning.map((r, i) => <div key={i} style={{ color: C.yellow, marginBottom: 6 }}>THINK: {r}</div>)}
                   {logs.map((l, i) => <div key={i} style={{ color: C.accent }}>[{l.phase}] {l.tool}{l.text ? ": " + l.text : ""}</div>} </>
              ) : (
                <div style={{ color: C.textMid }}>{fileCount === 0 ? "No files saved yet." : fileCount + " file(s) saved to /arc-sessions/"}</div>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          {!isRunning ? (
            <button onClick={handleRun} disabled={!task.trim()} style={{ display: "flex", alignItems: "center", gap: 8, background: task.trim() ? C.green : "transparent", border: "1px solid " + (task.trim() ? C.green : C.border2), color: task.trim() ? "#000" : C.textDim, fontFamily: C.mono, fontSize: 10, letterSpacing: 3, padding: "10px 28px", cursor: task.trim() ? "pointer" : "not-allowed" }}>
              <IconPlayerPlay size={12} /> RUN
            </button>
          ) : (
            <button onClick={handleStop} style={{ display: "flex", alignItems: "center", gap: 8, background: "transparent", border: "1px solid " + C.red + "44", color: C.red, fontFamily: C.mono, fontSize: 10, letterSpacing: 3, padding: "10px 28px", cursor: "pointer" }}>
              <IconSquare size={12} /> STOP
            </button>
          )}
          <button onClick={handleReset} style={{ display: "flex", alignItems: "center", gap: 8, background: "transparent", border: "1px solid " + C.border2, color: C.textMid, fontFamily: C.mono, fontSize: 10, letterSpacing: 3, padding: "10px 22px", cursor: "pointer" }}>
            <IconRefresh size={12} /> NEW TASK
          </button>
        </div>

        {status === "complete" && (
          <div style={{ marginTop: 24, background: C.bg2, border: "1px solid " + C.green + "22", padding: "16px 20px" }}>
            <div style={{ fontSize: 9, letterSpacing: 3, color: C.green, marginBottom: 10 }}>RESULT</div>
            <div style={{ fontSize: 11, lineHeight: 1.7, color: C.textMain, whiteSpace: "pre-wrap" }}>{result}</div>
          </div>
        )}
        <style>{"@keyframes pulse { 0%,100%{opacity:1}50%{opacity:0.3} } ::-webkit-scrollbar{width:3px;height:3px} ::-webkit-scrollbar-track{background:" + C.bg + "} ::-webkit-scrollbar-thumb{background:" + C.border2 + "} textarea::placeholder{color:" + C.textDim + "}"}</style>
      </div>
    </div>
  );
}
