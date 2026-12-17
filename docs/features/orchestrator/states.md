---
title: Orchestrator — states
owner: gentle-cowork-team
sources:
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/orchestrator/master.ts
  - src/orchestrator/verdict.ts
verified: 6c2f540
status: current
---

# Orchestrator — states

## MasterOrchestrator lifecycle

```mermaid
stateDiagram-v2
    [*] --> idle : new MasterOrchestrator()
    idle --> running : startChain(objective)
    running --> awaiting_worker : assignStep() → waiting for worker
    awaiting_worker --> running : worker connected + step assigned
    running --> awaiting_result : step assigned to worker
    awaiting_result --> running : step_result received (APPROVE)
    awaiting_result --> retrying : step_result received (CHANGES)
    retrying --> running : re-assign step (retries < 3)
    retrying --> failed : max retries exceeded
    running --> completed : all steps APPROVE
    running --> failed : error / timeout
    completed --> [*]
    failed --> [*]
```

## Worker (LocalWorker) lifecycle

```mermaid
stateDiagram-v2
    [*] --> disconnected : new LocalWorker()
    disconnected --> connecting : connect(masterUrl)
    connecting --> registering : WS connected
    registering --> registered : register_worker → welcome
    registered --> idle : waiting for assign_step
    idle --> executing : assign_step received
    executing --> reporting : subagent completes
    reporting --> idle : step_result sent
    idle --> disconnected : WS close / error
    disconnected --> [*]
```

## Lease lifecycle

```mermaid
stateDiagram-v2
    [*] --> requested : lease_request
    requested --> granted : lease_grant (fence, expiresAt)
    granted --> active : worker uses lease
    active --> released : lease_release
    active --> expired : now > expiresAt
    released --> [*]
    expired --> [*]
```

## StepAssignment lifecycle

```mermaid
stateDiagram-v2
    [*] --> assigned : MasterOrchestrator.assignStep()
    assigned --> executing : worker acknowledges / starts subagent
    executing --> completed : step_result (APPROVE)
    executing --> failed : step_result (CHANGES) or error/timeout
    completed --> [*]
    failed --> [*] : (may trigger retry → new assignment)
```

## Verdict states (Verifier outcome)

```mermaid
stateDiagram-v2
    [*] --> verifying : runVerifier / runNativeVerify
    verifying --> APPROVE : all S# pass
    verifying --> CHANGES : any S# fail
    APPROVE --> [*]
    CHANGES --> [*] : (triggers retry in Cycle)
```

## Code that performs transitions

| Transition | Code | Notes |
|---|---|---|
| `idle` → `running` | `src/orchestrator/master.ts:MasterOrchestrator.startChain()` | Creates chain, assigns first step |
| `running` → `awaiting_worker` | `MasterOrchestrator.assignStep()` | No suitable worker available |
| `awaiting_worker` → `running` | `WorkerRegistry.onWorkerRegistered()` | Worker with needed capability connects |
| `running` → `awaiting_result` | `RemoteBridge.sendAssignStep()` | Step sent to worker |
| `awaiting_result` → `running` | `RemoteBridge.handleStepResult()` + `APPROVE` | Next step or completion |
| `awaiting_result` → `retrying` | `RemoteBridge.handleStepResult()` + `CHANGES` | Retry count < 3 |
| `retrying` → `running` | `Cycle.retryStep()` | Re-assign same step |
| `retrying` → `failed` | `Cycle.retryStep()` | Retry count ≥ 3 |
| `running` → `completed` | `Cycle` finishes all steps | All `APPROVE` |
| `running` → `failed` | Error in chain / timeout | `MasterOrchestrator` catch |
| `disconnected` → `connecting` | `src/orchestrator/worker.ts:LocalWorker.connect()` | WS client connect |
| `connecting` → `registering` | WS `open` event | TLS established |
| `registering` → `registered` | `handleWelcome()` | Server accepted registration |
| `registered` → `idle` | After welcome | Ready for work |
| `idle` → `executing` | `handleAssignStep()` | Spawns subagent |
| `executing` → `reporting` | Subagent returns | Result ready |
| `reporting` → `idle` | `sendStepResult()` | Result sent to master |
| `idle` → `disconnected` | WS `close`/`error` | Connection lost |

## Findings (code vs diagram)

> Inferred: The `MasterOrchestrator` doesn't have an explicit `awaiting_worker` state in code — it polls `WorkerRegistry` for available workers when assigning. The diagram separates it for clarity.

> Inferred: `LocalWorker` has no explicit `registering` state — registration is fire-and-forget after WS open. The diagram shows it for completeness.

> Inferred: Lease expiry is checked lazily (on next lease request or heartbeat), not via a background timer.

## Open questions

- Should there be a `paused` state for master (e.g., waiting for human approval)?
- Is there a need for `WorkerRegistration` to track multiple capabilities per worker?
- Should lease renewal be automatic via heartbeat?