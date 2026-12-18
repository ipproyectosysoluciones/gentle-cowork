---
title: Dogfood — states
owner: gentle-cowork-team
sources:
  - scripts/dogfood-native.ts
  - scripts/dogfood-master.ts
  - scripts/dogfood-worker.ts
verified: 6c2f540
status: current
---

# Dogfood — states

## dogfood-native.ts (main) lifecycle

```mermaid
stateDiagram-v2
    [*] --> parsing_args : run --timeout N
    parsing_args --> spawning_master : bash_background master
    parsing_args --> spawning_worker : bash_background worker
    spawning_master --> waiting_master : job started
    spawning_worker --> waiting_worker : job started
    waiting_master --> master_done : job exits
    waiting_worker --> worker_done : job exits
    master_done --> checking_results : both done
    worker_done --> checking_results : both done
    checking_results --> completed : both exit code 0
    checking_results --> failed : any non-zero
    completed --> [*]
    failed --> [*]
```

## dogfood-master.ts lifecycle

```mermaid
stateDiagram-v2
    [*] --> init : main()
    init --> starting_ws : create WS server
    starting_ws --> ws_ready : server listening
    ws_ready --> setup_allowlist : write allowlist.json
    setup_allowlist --> starting_chain : MasterOrchestrator.startChain()
    starting_chain --> chain_running : chain in progress
    chain_running --> chain_completed : all steps APPROVE
    chain_running --> chain_failed : error / timeout / max retries
    chain_completed --> shutdown_ws : stop server
    chain_failed --> shutdown_ws : stop server
    shutdown_ws --> [*] : exit(0 or 1)
```

## dogfood-worker.ts lifecycle

```mermaid
stateDiagram-v2
    [*] --> init : main()
    init --> connecting : LocalWorker.connect()
    connecting --> registering : WS connected
    registering --> registered : register_worker → welcome
    registered --> idle : waiting for assign_step
    idle --> executing : assign_step received
    executing --> reporting : subagent completes
    reporting --> idle : step_result sent
    idle --> shutdown : WS close / master done
    shutdown --> [*] : exit(0)
```

## Code that performs transitions

| Transition | Code | Notes |
|---|---|---|
| `parsing_args` → `spawning_master` | `scripts/dogfood-native.ts` | `bash_background` with master script |
| `parsing_args` → `spawning_worker` | `dogfood-native.ts` | `bash_background` with worker script |
| `waiting_master` → `master_done` | Background job exit | Captures exit code |
| `init` → `starting_ws` | `scripts/dogfood-master.ts` | `startServer()` from zero-trust |
| `starting_ws` → `ws_ready` | `server.listen()` | Port `TEST_PORT` |
| `ws_ready` → `setup_allowlist` | `dogfood-master.ts` | `allowlistStore.addWorker()` |
| `setup_allowlist` → `starting_chain` | `MasterOrchestrator.startChain()` | Dogfood objective |
| `starting_chain` → `chain_running` | Chain begins | Planner → Implementer → Verifier |
| `chain_running` → `chain_completed` | All steps APPROVE | Contract → `completed` |
| `chain_running` → `chain_failed` | Error/timeout/retries | Contract → `failed` |
| `init` → `connecting` | `scripts/dogfood-worker.ts` | `LocalWorker.connect()` |
| `connecting` → `registering` | WS `open` event | TLS established |
| `registering` → `registered` | `handleWelcome()` | Master accepted |
| `idle` → `executing` | `handleAssignStep()` | Spawns subagent |
| `executing` → `reporting` | Subagent returns | Result ready |
| `reporting` → `idle` | `sendStepResult()` | Back to waiting |

## Findings (code vs diagram)

> Inferred: The master and worker run as separate `bash_background` jobs, not as subagents. They are full Pi sessions (via `tsx` scripts) that load the extension.

> Inferred: The master writes `allowlist.json` to the shared dir before starting the chain, so the worker can register.

> Inferred: The worker exits when the master closes the WS connection (chain completed/failed).

## Open questions

- Should dogfood support running multiple chains in sequence?
- Is there a need for a `paused` state to inspect intermediate state?
- Should dogfood validate the blackboard content after completion?