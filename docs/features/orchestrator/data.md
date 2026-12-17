---
title: Orchestrator — data
owner: gentle-cowork-team
sources:
  - src/orchestrator/types.ts
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/ws/protocol.ts
verified: 6c2f540
status: current
---

# Orchestrator — data

## Entities

```mermaid
erDiagram
    WorkerRegistration {
        string nodeId PK
        string role "planner | implementer | verifier | worker"
        string[] capabilities
        string status "connected | disconnected | stale"
        string connectedAt ISO
        string lastHeartbeat ISO
        WebSocket connection
    }
    Lease {
        string id PK
        string workerNodeId FK
        int fence "Cryptographic nonce"
        string expiresAt ISO
        boolean active
    }
    StepAssignment {
        string id PK
        string contractId FK
        int stepIndex
        string workerNodeId FK
        string status "assigned | executing | completed | failed"
        string assignedAt ISO
        string completedAt ISO?
    }
    StepResult {
        string id PK
        string assignmentId FK
        string workerNodeId FK
        string verdict "APPROVE | CHANGES"
        string[] artifacts
        string report
        string completedAt ISO
    }
```

## Data dictionary

### WorkerRegistration

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `nodeId` | string | Unique worker identifier | Allowlist key | `WorkerRegistry.register` |
| `role` | string | Worker's role in chain | `planner`, `implementer`, `verifier`, `worker` | WS `register` message |
| `capabilities` | string[] | Subset of roles worker can perform | Subset of above | Allowlist / registration |
| `status` | string | Connection state | `connected`, `disconnected`, `stale` | `HeartbeatMonitor` |
| `connectedAt` | string | ISO timestamp of registration | — | `WorkerRegistry.register` |
| `lastHeartbeat` | string | ISO timestamp of last heartbeat | — | `handleHeartbeat` |
| `connection` | WebSocket | Live WS connection | — | WS server |

### Lease

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `id` | string | Lease identifier | UUID | `LeaseManager.grant` |
| `workerNodeId` | string | Worker holding lease | Registered nodeId | `LeaseManager.grant` |
| `fence` | int | Cryptographic nonce (timestamp ms) | `generateFence()` | `LeaseManager.grant` |
| `expiresAt` | string | ISO timestamp of expiry | `now + 30s` default | `LeaseManager.grant` |
| `active` | boolean | Lease not expired/released | `true`/`false` | `LeaseManager` |

### StepAssignment

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `id` | string | Assignment identifier | UUID | `MasterOrchestrator.assignStep` |
| `contractId` | string | Parent TaskContract | `gc-N`, `vc-N`, `ch-N` | `MasterOrchestrator` |
| `stepIndex` | int | Step number in plan | 0-based | `MasterOrchestrator` |
| `workerNodeId` | string | Assigned worker | Registered nodeId | `MasterOrchestrator` |
| `status` | string | Assignment lifecycle | `assigned`, `executing`, `completed`, `failed` | `MasterOrchestrator` / `RemoteBridge` |
| `assignedAt` | string | ISO timestamp | — | `MasterOrchestrator` |
| `completedAt` | string? | ISO timestamp if done | — | `RemoteBridge` |

### StepResult

| Field | Type | Meaning | Valid values | Written by |
|---|---|---|---|---|
| `id` | string | Result identifier | UUID | `RemoteBridge.handleStepResult` |
| `assignmentId` | string | Parent assignment | StepAssignment.id | `RemoteBridge` |
| `workerNodeId` | string | Worker that produced result | Registered nodeId | `RemoteBridge` |
| `verdict` | string | Verifier verdict | `APPROVE`, `CHANGES` | `RemoteBridge` |
| `artifacts` | string[] | JSON artifacts from step | Valid JSON | `RemoteBridge` |
| `report` | string | Human-readable report | — | `RemoteBridge` |
| `completedAt` | string | ISO timestamp | — | `RemoteBridge` |

## WS Protocol Messages

See `src/ws/protocol.ts` for TypeScript interfaces. Key message types:

| Type | Direction | Payload |
|---|---|---|
| `register_worker` | Worker → Master | `{nodeId, role, capabilities}` |
| `welcome` | Master → Worker | `{protocol, serverNodeId}` |
| `assign_step` | Master → Worker | `{assignmentId, contractId, stepIndex, objective, scope, criteria, specRef}` |
| `step_result` | Worker → Master | `{assignmentId, verdict, artifacts, report}` |
| `heartbeat` | Worker → Master | `{nodeId, timestamp}` |
| `lease_request` | Worker → Master | `{workerNodeId}` |
| `lease_grant` | Master → Worker | `{granted, fence, expiresAt}` |
| `lease_release` | Worker → Master | `{workerNodeId, leaseId}` |
| `error` | Both | `{code, message}` |

## Blackboard integration

Orchestrator persists high-level `TaskContract` to blackboard; detailed worker/lease/assignment state is in-memory (MasterOrchestrator) with heartbeats providing liveness.

## Open questions

- Should WorkerRegistration/Lease/Assignment be persisted to blackboard for crash recovery?
- Is there a need for a separate "orchestrator state" file vs blackboard?
- Should StepResult include structured error info for CHANGES?