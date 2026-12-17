---
title: Orchestrator — master-worker coordination
owner: gentle-cowork-team
sources:
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/orchestrator/remote-bridge.ts
  - src/orchestrator/launcher.ts
  - src/orchestrator/executor.ts

  - src/orchestrator/types.ts
  - src/orchestrator/verdict.ts
verified: 6c2f540
status: current
---

# Orchestrator

The **orchestrator** is the multi-node coordination layer (Phase 5) that runs a **master Pi session** coordinating **worker Pi sessions** over WebSocket transport with zero-trust security. It manages the delegation lifecycle: registering workers, assigning steps, collecting results, handling leases, and persisting state to the blackboard.

## Purpose

- Enable horizontal scaling: multiple workers execute delegated work in parallel
- Master orchestrates the planner → implementer → verifier chain across workers
- Zero-trust transport (mTLS, allowlist, per-role permissions)
- Survives worker failures via lease fencing and heartbeat monitoring

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph master["Master Pi session"]
        master_orch["MasterOrchestrator\norchestrates chain"]
        registry["WorkerRegistry\nallowlist + connections"]
        lease_mgr["LeaseManager\nfence + expiry"]
        hb_monitor["HeartbeatMonitor\ndetects stale workers"]
        ws_server["WS Server\nport 4318, mTLS"]
        admin_api["Admin API\nport 4319, rate limited"]
        board["Blackboard\nshared state"]
    end
    
    subgraph worker["Worker Pi session(s)"]
        worker_orch["LocalWorker\nexecutes assigned steps"]
        ws_client["WS Client\nmTLS"]
        subagent["pi --mode rpc\nsubagent spawn"]
    end
    
    master_orch --> registry
    master_orch --> lease_mgr
    master_orch --> hb_monitor
    master_orch --> board
    registry --> ws_server
    lease_mgr --> ws_server
    hb_monitor --> ws_server
    ws_server <--->|"mTLS"| ws_client
    ws_client --> worker_orch
    worker_orch --> subagent
    worker_orch -.->|"step_result"| ws_client
```

| Component | Responsibility | Code |
|---|---|---|
| `MasterOrchestrator` | High-level chain orchestration, worker assignment, result collection | `src/orchestrator/master.ts` |
| `WorkerRegistry` | Tracks registered workers, capabilities, connection state | `src/orchestrator/master.ts` |
| `LeaseManager` | Issues/validates lease fences, handles expiry/renewal | `src/orchestrator/master.ts` |
| `HeartbeatMonitor` | Detects stale workers via missed heartbeats | `src/orchestrator/master.ts` |
| `LocalWorker` | Worker-side: receives assignments, spawns subagents, reports results | `src/orchestrator/worker.ts` |
| `RemoteBridge` | Master-side proxy to worker via WS | `src/orchestrator/remote-bridge.ts` |
| `Launcher` | Spawns master/worker processes for dogfood/local testing | `src/orchestrator/launcher.ts` |
| `Executor` | Executes a single plan step via subagent | `src/orchestrator/executor.ts` |
| `Cycle` | Manages planner → implementer → verifier cycle with retries | `src/orchestrator/cycle.ts` |
| `Verdict` | Verifier verdict types (`APPROVE`, `CHANGES`) | `src/orchestrator/verdict.ts` |

## Depends on / used by

- **Uses:** `src/ws/` (transport), `src/zero-trust/` (security), `src/blackboard.ts` (state), `src/subagent.ts` (spawn), `src/types.ts` (TaskContract)
- **Used by:** `scripts/dogfood-native.ts`, `scripts/dogfood-master.ts`, `scripts/dogfood-worker.ts`, `scripts/launch-remote-worker.ts`

## See also

[Data](data.md) · [States](states.md) · [Flows](flows.md) · [Zero-Trust](../zero-trust/README.md) · [Dogfood](../dogfood/README.md) · ADRs: [0001](../../adr/0001-gentle-cowork-as-domain-layer.md)