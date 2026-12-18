---
title: Dogfood — native multi-node validation
owner: gentle-cowork-team
sources:
  - scripts/dogfood-native.ts
  - scripts/dogfood-master.ts
  - scripts/dogfood-worker.ts
  - scripts/dogfood-common.ts
  - src/gentle-cowork.ts
verified: 6c2f540
status: current
---

# Dogfood

The **dogfood** feature runs the orchestrator's own multi-node validation using **Pi native background jobs** (`bash_background`). It starts a master and worker Pi session that coordinate through a shared blackboard directory, exercising the full Phase 5 local multi-node stack.

## Purpose

- Validate multi-node orchestration end-to-end
- Test WS transport, mTLS, allowlist, role permissions
- Verify blackboard persistence across processes
- Exercise the planner → implementer → verifier chain across nodes
- Run via native Pi background jobs (no external process manager)

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph pi["Pi Session (host)"]
        bg["bash_background\n(native Pi tool)"]
        ext["gentle-cowork extension\n/cowork-dogfood"]
    end
    
    subgraph master_proc["Master Process (tsx)"]
        master_script["dogfood-master.ts\nMasterOrchestrator"]
        master_ws["WS Server\nport 4318"]
    end
    
    subgraph worker_proc["Worker Process (tsx)"]
        worker_script["dogfood-worker.ts\nLocalWorker"]
        worker_ws["WS Client\nmTLS"]
    end
    
    subgraph shared["Shared Directory"]
        board["blackboard.json"]
        allowlist["allowlist.json"]
        ca["ca.pem"]
    end
    
    ext -->|"spawns via"| bg
    bg -->|"runs"| master_script
    bg -->|"runs"| worker_script
    master_script --> master_ws
    worker_script --> worker_ws
    master_ws <--->|"mTLS"| worker_ws
    master_script --> board
    worker_script --> board
    master_script --> allowlist
    master_script --> ca
```

| Component | Responsibility | Code |
|---|---|---|
| `dogfood-native.ts` | Main entry: spawns master + worker via `bash_background` | `scripts/dogfood-native.ts` |
| `dogfood-master.ts` | Master: starts WS server, runs chain, waits for completion | `scripts/dogfood-master.ts` |
| `dogfood-worker.ts` | Worker: connects to master, registers, executes assignments | `scripts/dogfood-worker.ts` |
| `dogfood-common.ts` | Shared: blackboard path, allowlist setup, cert paths | `scripts/dogfood-common.ts` |
| `/cowork-dogfood` | Extension command: triggers native dogfood run | `src/gentle-cowork.ts:DOGFOOD_COMMAND` |

## Depends on / used by

- **Uses:** `bash_background` (native Pi), `src/orchestrator/`, `src/zero-trust/`, `src/blackboard.ts`
- **Used by:** `/cowork-dogfood run`, `npm run dogfood:run`, `npm run dogfood:master/worker`

## See also

[Data](data.md) · [States](states.md) · [Flows](flows.md) · [Orchestrator](../orchestrator/README.md) · [Zero-Trust](../zero-trust/README.md) · ADRs: [0001](../../adr/0001-gentle-cowork-as-domain-layer.md)