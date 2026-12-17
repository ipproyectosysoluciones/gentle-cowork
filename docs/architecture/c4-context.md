---
title: System context (C4 level 1)
owner: gentle-cowork-team
sources:
  - src/gentle-cowork.ts
  - src/types.ts
  - README.md
  - ROADMAP.md
verified: 6c2f540
status: current
---

# System context

**gentle-cowork** is a multi-role orchestration extension for **Pi / gentle-shell** that turns Organic Driven Development (ODD) delegation decisions into a structured, verified, multi-role workflow. It intercepts delegation triggers from the host agent, applies role orchestration (planner → implementer → verifier) when a named ODD reason exists, and persists contract state to a shared blackboard. The intelligence stays in the host Pi session; gentle-cowork only routes and records.

```mermaid
flowchart LR
    user(["Developer<br/>Uses Pi / gentle-shell"])
    pi["<b>Pi / gentle-shell</b><br/>ODD orchestrator, native delegation"]
    ext["<b>gentle-cowork extension</b><br/>Role orchestration, blackboard, native review integration"]
    
    subgraph ext_internal["gentle-cowork internals"]
        hook["tool_call hook<br/>(delegation intercept)"]
        planner["cowork-planner<br/>(read-only)"]
        implementer["cowork-implementer<br/>(scoped write)"]
        verifier["cowork-verifier<br/>(read + tests)"]
        board["Blackboard<br/>(.gentle-cowork/blackboard.json)"]
        native_review["gentle-shell native review<br/>(review-readability + review-reliability)"]
    end
    
    subgraph multi_node["Multi-node (Phase 5)"]
        master["Master session<br/>(orchestrator)"]
        worker["Worker session(s)<br/>(pi --mode rpc)"]
        ws["WebSocket transport<br/>(port 4318, mTLS)"]
        dogfood["Dogfood runner<br/>(bash_background)"]
    end
    
    user -->|"Describes work, runs /cowork-*"| pi
    pi -->|"Loads extension, emits tool_call"| ext
    ext --> hook
    hook -->|"Named reason exists"| planner
    hook -->|"No named reason"| pi
    planner -->|"Plan with steps"| implementer
    implementer -->|"Artifact summary"| verifier
    verifier -->|"Per-S# verdict via native review"| native_review
    native_review -.->|"APPROVE / CHANGES"| implementer
    planner -.->|"Persist contract"| board
    implementer -.->|"Persist contract"| board
    verifier -.->|"Persist contract"| board
    board -.->|"Reload on session_start"| ext
    
    master -->|"Spawns workers"| worker
    master <--->|"WS + mTLS"| ws <---> worker
    dogfood -.->|"Runs master+worker via Pi bg jobs"| master
    dogfood -.->|"Runs master+worker via Pi bg jobs"| worker
```

| Actor or system | Role | Integration | Owner |
|---|---|---|---|
| Developer | Initiates work, runs commands | Pi/gentle-shell CLI, extension commands | — |
| Pi / gentle-shell | Host ODD orchestrator, native delegation | Extension API, tool_call hook, subagent spawn (`pi --mode rpc`) | Gentleman-Programming |
| gentle-cowork extension | Role orchestration, blackboard persistence, native review integration | Loaded via `pi -e ./src/gentle-cowork.ts` | gentle-cowork-team |
| cowork-planner | Decomposes objective into plan | Subagent (read-only) | gentle-cowork-team |
| cowork-implementer | Executes one plan step | Subagent (scoped write) | gentle-cowork-team |
| cowork-verifier | Validates per ODD spec (S#) | Subagent (read + tests), native review | gentle-cowork-team |
| gentle-shell native review | Code review with lenses | `review.start`/`review.finalize`, lenses `review-readability` + `review-reliability` | Gentleman-Programming |
| Blackboard | Shared orchestration state | Atomic JSON, file locking, lease/fence, version counter | gentle-cowork-team |
| Master session | Multi-node orchestrator | WebSocket transport, spawns workers | gentle-cowork-team |
| Worker session | Executes delegated work | `pi --mode rpc`, registers on blackboard | gentle-cowork-team |
| WebSocket transport | Master-worker communication | Port 4318, mTLS (C1), rate limiting (C7) | gentle-cowork-team |
| Dogfood runner | Native Pi background job validation | `bash_background`, `scripts/dogfood-native.ts` | gentle-cowork-team |

## Open questions

- Should the extension also support remote workers over SSH tunnels (Phase 5 remote) as a documented container?
- Is there a need for a separate "operator" actor for remote worker provisioning?

> Inferred: The extension is designed to be invisible to ODD — the user never invokes `/cowork` explicitly for normal flows; the tool_call hook intercepts native delegation automatically when a named reason exists.