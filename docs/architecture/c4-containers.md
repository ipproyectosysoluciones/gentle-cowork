---
title: Containers (C4 level 2)
owner: gentle-cowork-team
sources:
  - src/gentle-cowork.ts
  - src/types.ts
  - src/blackboard.ts
  - src/verifier.ts
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/orchestrator/remote-bridge.ts
  - src/subagent.ts
  - src/zero-trust/
  - src/ws/server.ts
  - src/ws/server.ts
  - scripts/dogfood-native.ts
  - package.json
verified: 6c2f540
status: current
---

# Containers

gentle-cowork is a **Pi/gentle-shell extension**, not a standalone deployable. Its "containers" are the runtime components that exist within a Pi session and, for multi-node, across Pi sessions.

```mermaid
flowchart LR
    user(["Developer"])
    pi["<b>Pi / gentle-shell session</b><br/>Node.js ≥ 24, ESM"]
    
    subgraph ext["gentle-cowork extension (loaded in Pi session)"]
        hook["tool_call hook<br/>Delegation interceptor"]
        cmds["Registered commands<br/>/cowork, /cowork-verify, /cowork-chain, /cowork-dogfood"]
        board["Blackboard<br/>(.gentle-cowork/blackboard.json)<br/>+ Decision Graph<br/>+ Tech Debt Registry"]
        planner["cowork-planner subagent<br/>(pi --mode rpc, read-only)"]
        implementer["cowork-implementer subagent<br/>(pi --mode rpc, scoped write)"]
        verifier["cowork-verifier subagent<br/>(pi --mode rpc, read + tests)"]
        native_review["gentle-shell native review<br/>(review.start/finalize, lenses)"]
    end
    
    subgraph multi_node["Multi-node (Phase 5)"]
        master["Master Pi session<br/>(orchestrator)"]
        worker["Worker Pi session(s)<br/>(pi --mode rpc)"]
        ws_server["WS Server<br/>Port 4318, mTLS"]
        ws_client["WS Client<br/>mTLS"]
        admin_api["Admin API<br/>:4319, rate limited"]
    end
    
    subgraph infra["Infrastructure (native gentle-pi 4.7)"]
        bg_jobs["bash_background<br/>Native background jobs"]
        fallback["profile-fallbacks.json<br/>Model fallback chains"]
        guards["Command guards<br/>once/session/always/deny"]
        herdr["Herdr state<br/>~/.herdr/sessions/"]
        tui["TUI Riel<br/>Sidebar/rail integration"]
        crypto["Crypto primitives<br/>generateFence, generateNonce"]
    end
    
    user -->|"pi -e ./src/gentle-cowork.ts"| pi
    pi -->|"Loads extension"| ext
    ext --> hook
    ext --> cmds
    hook -.->|"Named reason"| planner
    hook -.->|"No reason → native"| pi
    planner -->|"Plan"| implementer
    implementer -->|"Artifact"| verifier
    verifier -->|"Per-S# verdict"| native_review
    native_review -.->|"APPROVE/CHANGES"| implementer
    planner -.->|"Persist"| board
    implementer -.->|"Persist"| board
    verifier -.->|"Persist"| board
    
    master -->|"Spawns"| worker
    master -->|"Hosts"| ws_server
    master -->|"Hosts"| admin_api
    worker -->|"Connects"| ws_client
    ws_server <--->|"mTLS, C1/C6"| ws_client
    master -.->|"Dogfood via"| bg_jobs
    worker -.->|"Dogfood via"| bg_jobs
    ext -.->|"Uses"| fallback
    cmds -.->|"Guarded by"| guards
    master -.->|"Exports state"| herdr
    ext -.->|"Dashboard via"| tui
    board -.->|"Uses"| crypto
```

| Container | Technology | Responsibility | Code | Deployed as |
|---|---|---|---|---|
| **Pi session (host)** | Node.js ≥ 24, ESM | Hosts the extension, runs native delegation, spawns subagents | — | Developer machine / CI |
| **gentle-cowork extension** | TypeScript, loaded via `pi -e` | Registers commands, hooks tool_call, orchestrates roles | `src/gentle-cowork.ts` | In Pi session |
| **tool_call hook** | Extension API | Intercepts delegation triggers, applies role orchestration | `src/gentle-cowork.ts:pi.on("tool_call")` | In Pi session |
| **Registered commands** | Extension API | `/cowork`, `/cowork-contract`, `/cowork-verify`, `/cowork-chain`, `/cowork-dogfood` | `src/gentle-cowork.ts:pi.registerCommand` | In Pi session |
| **Blackboard** | Atomic JSON + file locking | Shared orchestration state, contract persistence, lease/fence, **decision graph, tech debt registry** | `src/blackboard.ts` | `.gentle-cowork/blackboard.json` (file) |
| **cowork-planner subagent** | `pi --mode rpc` | Read-only decomposition of objective into plan | `agents/cowork-planner.md` | Child Pi process |
| **cowork-implementer subagent** | `pi --mode rpc` | Scoped write execution of one plan step | `agents/cowork-implementer.md` | Child Pi process |
| **cowork-verifier subagent** | `pi --mode rpc` | Read + tests validation per ODD spec (S#) | `agents/cowork-verifier.md` | Child Pi process |
| **gentle-shell native review** | `review.start`/`review.finalize` | Code review with lenses `review-readability` + `review-reliability` | `gentle-pi` (native) | In Pi session |
| **Master Pi session** | Node.js ≥ 24, ESM | Multi-node orchestrator, hosts WS server & Admin API | `src/orchestrator/master.ts` | VPS / developer machine |
| **Worker Pi session** | Node.js ≥ 24, ESM | Executes delegated work, registers on blackboard | `src/orchestrator/worker.ts` | VPS / Docker container |
| **WS Server** | `ws` library, mTLS | Master-worker communication (port 4318) | `src/ws/server.ts` | Master session |
| **WS Client** | `ws` library, mTLS | Worker connection to master | `src/ws/client.ts` | Worker session |
| **Admin API** | HTTP + security headers | Allowlist, pairing, verification endpoints | `src/zero-trust/admin-api.ts` | Master session (port 4319) |
| **bash_background** | Native Pi tool | Background job execution for dogfood | `gentle-pi` (native) | In Pi session |
| **Profile fallbacks** | JSON config | Model fallback chains (Nemotron-3-Ultra → Nemotron-3-Super) | `profile-fallbacks.json` | In Pi session |
| **Command guards** | Native Pi policy | Guard policies for `/cowork-*` commands (confirm) | `.pi/gentle-ai/runtime-guardrails.json` | In Pi session |
| **Herdr state** | JSON per session | Master/worker lifecycle state export | `src/herdr-state.ts`, `~/.herdr/sessions/` | Per session file |
| **TUI Riel** | Native Pi integration | Blackboard dashboard in sidebar/rail | `design/blackboard-dashboard/`, `src/dashboard.ts` | In Pi session |
| **Crypto primitives** | `node-forge` | `generateFence`, `generateNonce`, `isTimestampFresh` | `src/zero-trust/crypto.ts` | In extension |

## Open questions

- Should the WS server/Admin API be documented as separate containers when they only exist in multi-node mode?
- Is the dogfood runner a container or just a script using native background jobs?

> Inferred: The extension has no independent deployment — it only exists loaded inside a Pi session. Multi-node adds the Master/Worker session pair with WS transport.