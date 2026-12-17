---
title: Blackboard — shared orchestration state
owner: gentle-cowork-team
sources:
  - src/blackboard.ts
  - src/blackboard.test.ts
  - src/types.ts
  - src/gentle-cowork.ts
verified: 6c2f540
status: current
---

# Blackboard

The **blackboard** is the shared orchestration state file (`.gentle-cowork/blackboard.json`) that persists every `TaskContract` transition, **decision graph** (Phase 7.1), and **tech debt registry** (Phase 7.2). It provides atomic JSON persistence with file locking, cryptographic lease fencing, and optimistic concurrency via version counters. It survives daemon restarts (`session_start` reload).

## Purpose

- Durable contract state across Pi session restarts
- Coordination between master/worker in multi-node (Phase 5)
- Audit trail of every delegation (history with version, timestamp, nodeId, leaseFence)
- Concurrency control for parallel contract updates
- **Decision graph persistence (Phase 7.1): architectural decisions, dependencies, code references**
- **Tech debt registry (Phase 7.2): technical debt items, severity, state, affected contracts**

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph ext["gentle-cowork extension"]
        hook["tool_call hook"]
        cmds["Commands\n/cowork-*"]
        board_api["Blackboard API\nputContract, getContract, listContracts\naddDecision, addDecisionEdge, getDecisionGraph\naddTechDebt, addTechDebtEdge, getTechDebtGraph\nqueryDebt"]
    end
    
    subgraph storage["Storage"]
        board_file[(".gentle-cowork/blackboard.json")]
        lock_file[(".lock.<random>")]
    end
    
    hook -.->|"persist on delegation"| board_api
    cmds -.->|"persist on command"| board_api
    board_api -->|"atomic write\n(temp + rename)"| board_file
    board_api -.->|"file lock"| lock_file
    board_api -.->|"reload on\nsession_start"| board_file
```

| Component | Responsibility | Code |
|---|---|---|
| `Blackboard` class | Core API: `putContract`, `getContract`, `listContracts`, `deleteContract`, `addDecision`, `addDecisionEdge`, `getDecisionGraph`, `getDecisionSubgraph`, `linkDecisionToContract`, `linkDecisionToCode`, `addTechDebt`, `addTechDebtEdge`, `getTechDebtGraph`, `getTechDebtSubgraph`, `linkDebtToContract`, `linkDebtToCode`, `updateDebtStatus`, `queryDebt` | `src/blackboard.ts:Blackboard` |
| `openBlackboard` | Factory: opens/creates board, handles corrupt/missing file | `src/blackboard.ts:openBlackboard` |
| `defaultBlackboardPath` | Resolves `.gentle-cowork/blackboard.json` relative to cwd | `src/blackboard.ts:defaultBlackboardPath` |
| File locking | `.lock.<random>` suffix, atomic acquire/release | `src/blackboard.ts:withLock` |
| Lease fence | `generateFence()` — cryptographic nonce for freshness | `src/zero-trust/crypto.ts` (via `generateNonce`) |
| Version counter | Optimistic concurrency: incremented on every update | `TaskContract.version` |

## Key operations

### Persist contract (`putContract`)

```typescript
// 1. Acquire file lock (random suffix, retry with backoff)
// 2. Read current board state
// 3. Check version match (optimistic lock)
// 4. Update contract in map, increment version
// 5. Write to temp file + atomic rename
// 6. Release lock
```

### Reload on session_start

```typescript
// In gentle-cowork.ts: pi.on("session_start")
// 1. openBlackboard(defaultBlackboardPath(ctx.cwd))
// 2. Restore contracts map
// 3. Recompute contractCounter, verifyCounter, chainCounter from max IDs
// 4. Set lastContract to most recent in_progress or last overall
```

## Data model

See [data.md](data.md) for `TaskContract` schema and ERD.

## States

See [states.md](states.md) for `TaskContract.status` lifecycle.

## Flows

See [flows.md](flows.md) for persistence and reload sequences.

## Depends on / used by

- **Uses:** `node:fs` (locking, atomic write), `node:crypto` (lease fence), `src/types.ts` (TaskContract), `src/architectural-memory.ts` (DecisionGraph, DecisionNode, DecisionEdge), `src/tech-debt.ts` (TechDebtGraph, TechDebtNode, TechDebtEdge)
- **Used by:** `src/gentle-cowork.ts` (commands, tool_call hook, session_start), multi-node master/worker

## See also

[Data](data.md) · [States](states.md) · [Flows](flows.md) · ADRs: [0001](../../adr/0001-gentle-cowork-as-domain-layer.md)