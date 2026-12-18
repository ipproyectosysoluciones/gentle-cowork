---
title: Dogfood — data
owner: gentle-cowork-team
sources:
  - scripts/dogfood-native.ts
  - scripts/dogfood-master.ts
  - scripts/dogfood-worker.ts
  - scripts/dogfood-common.ts
verified: 6c2f540
status: current
---

# Dogfood — data

## Shared Directory Structure

```
<shared-dir>/
├── blackboard.json          # Shared blackboard (both processes)
├── allowlist.json           # Worker allowlist (master writes)
├── ca.pem                   # CA certificate (copied from project root)
└── logs/                    # Optional: process logs
```

## Dogfood Configuration

| Parameter | Default | Source |
|---|---|---|
| `sharedDir` | `/tmp/gentle-cowork-dogfood` | `DOG_FOOD_SHARED_DIR` env / `--shared-dir` |
| `timeout` | 300s | `--timeout` arg (max 1800s) |
| `TEST_PORT` | 4322 | `process.env.TEST_PORT` |
| `ca.pem` source | Project root | `scripts/dogfood-common.ts` |

## Master Process Data

| Data | Purpose |
|---|---|
| `MasterOrchestrator` instance | Runs chain, manages workers |
| WS Server | Listens on `TEST_PORT` (4322) |
| Allowlist | Adds test worker nodeId |
| Blackboard | Shared with worker via `sharedDir` |

## Worker Process Data

| Data | Purpose |
|---|---|
| `LocalWorker` instance | Connects to master, executes steps |
| WS Client | Connects to `wss://localhost:TEST_PORT` |
| Blackboard | Shared with master via `sharedDir` |

## Environment Variables

| Variable | Set by | Used by |
|---|---|---|
| `DOG_FOOD_SHARED_DIR` | `dogfood-native.ts` | Both processes |
| `TEST_PORT` | `dogfood-native.ts` | WS server/client |
| `GENTLE_COWORK_ROLE` | Not set (master/worker are top-level) | Extension guard |

## Test Contract

Dogfood runs a predefined chain with:

```typescript
const DOGFOOD_OBJECTIVE = "Create a minimal TaskContract validator that checks specRef exists";
const DOGFOOD_SPEC_REF = "odd/tasks/gentle-cowork-extension.md";
```

Expected chain steps:
1. **Planner**: Decompose into 1-2 steps
2. **Implementer**: Create validator function in `src/`
3. **Verifier**: Verify S1 (specRef exists) via native review

## Open questions

- Should dogfood run a more comprehensive test (multiple steps, CHANGES retry)?
- Is there a need for dogfood to test remote worker provisioning?
- Should dogfood results be persisted for CI integration?