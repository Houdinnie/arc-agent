# ARC Agent

> Autonomous Reasoning Loop — an OODA-based agent interface powered by Zo Computer.

![Status](https://img.shields.io/badge/status-live-green)
![Stack](https://img.shields.io/badge/stack-Zo%20Space%20%2B%20React-blue)

---

## What is this?

ARC Agent is a web-based autonomous agent that runs tasks through an **iterative OODA loop**:

```
OBSERVE → ORIENT → DECIDE → ACT → REFLECT
```

Each cycle produces observable output — streamed reasoning, logged tool calls, and saved result files. The agent uses Zo's native `/zo/ask` API, giving it full access to file operations, code execution, and web search.

---

## Features

| Feature | Description |
|---|---|
| **Streaming** | Reasoning and results arrive token-by-token via SSE |
| **Tool logging** | Every tool call is captured and displayed in the log panel |
| **Persistent sessions** | Every run is saved as JSON — reload a past session anytime |
| **File output** | Written files survive page refresh and live in your Zo workspace |
| **Session browser** | Dropdown to load and review previous runs |
| **Dark terminal UI** | IBM Plex Mono, high-contrast dark theme |

---

## Architecture

```
Browser (React)
    │
    ▼ POST /api/agent
Zo Space API route (Bun + Hono)
    │
    ▼ POST https://api.zo.computer/zo/ask
Zo Agent engine
    │
    ▼ SSE streaming
Browser (parses events → renders)
```

---

## API Routes

| Route | Method | Description |
|---|---|---|
| `/api/agent` | POST | Run a task through the agent loop |
| `/api/sessions` | GET | List all saved sessions |
| `/api/sessions/:id` | GET | Load a specific session |
| `/api/save-file` | POST | Save a file to the workspace |

---

## Setup

```bash
# Install dependencies
npm install

# Dev mode
npm run dev

# Build for production
npm run build
```

---

## Environment

- Zo Space (managed React + Hono backend)
- `ZO_CLIENT_IDENTITY_TOKEN` — auto-injected by Zo platform
- No additional secrets required

---

## License

MIT — Houdinnie / Zo Computer
