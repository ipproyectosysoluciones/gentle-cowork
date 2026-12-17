---
title: Orchestrator — flows
owner: gentle-cowork-team
sources:
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/orchestrator/remote-bridge.ts
  - src/orchestrator/master.ts
  - src/orchestrator/executor.ts
  - src/orchestrator/launcher.ts
  - src/ws/protocol.ts
verified: 6c2f540
status: current
---

# Orchestrator — flows

## Flow 1: Master starts chain

```mermaid
sequenceDiagram
    participant User
    participant Master as MasterOrchestrator
    participant Registry as WorkerRegistry
    participant Lease as LeaseManager
    participant Board as Blackboard
    participant WS as WS Server
    
    User->>Master: startChain(objective, specRef)
    Master->>Board: putContract(ch-N, in_progress)
    Master->>Registry: getAvailableWorkers(capabilities)
    alt Workers available
        Master->>Lease: grantLease(workerNodeId)
        Lease-->>Master: {fence, expiresAt}
        Master->>WS: assign_step to worker
    else No workers
        Master->>Registry: waitForWorker(capabilities)
        Registry-->>Master: (when worker registers)
        Master->>Lease: grantLease
        Master->>WS: assign_step
    end
```

## Flow 2: Worker executes step

```mermaid
sequenceDiagram
    participant Master
    participant WS as WS Transport
    participant Worker as LocalWorker
    participant Subagent as pi --mode rpc
    participant Board as Blackboard
    
    Master->>WS: assign_step {assignmentId, contractId, stepIndex, objective, scope, criteria, specRef}
    WS->>Worker: deliver message
    Worker->>Worker: handleAssignStep()
    Worker->>Subagent: spawn subagent (role=implementer)
    Subagent-->>Worker: readiness signal
    Worker->>Subagent: send step prompt
    Subagent->>Subagent: executes step (scoped write)
    Subagent-->>Worker: artifact summary
    Worker->>WS: step_result {assignmentId, verdict, artifacts, report}
    WS->>Master: deliver message
    Master->>Master: handleStepResult()
    Master->>Board: putContract(ch-N, in_progress, artifacts:[...])
```

## Flow 3: Verifier verdict and retry

```mermaid
sequenceDiagram
    participant Master
    participant WS
    participant Worker as Verifier Worker
    participant Subagent as pi --mode rpc (verifier)
    participant Native as gentle-shell native review
    participant Board as Blackboard
    
    Master->>WS: assign_step (role=verifier, includes previous artifacts)
    WS->>Worker: deliver
    Worker->>Subagent: spawn verifier subagent
    Subagent->>Native: review.start(lenses=[readability, reliability])
    Native-->>Subagent: lineageId, consent?
    alt Consent required
        Subagent->>Native: answerConsent(granted)
    end
    Subagent->>Native: captureResult(verification)
    Native-->>Subagent: acknowledged
    Subagent-->>Worker: verdict (APPROVE/CHANGES)
    Worker->>WS: step_result {verdict, artifacts, report}
    WS->>Master: deliver
    Master->>Master: handleStepResult()
    alt APPROVE
        Master->>Board: putContract(ch-N, completed)
    else CHANGES
        Master->>Master: Cycle.retryStep()
        Master->>Board: putContract(ch-N, in_progress, retryCount+1)
        Master->>Registry: getWorker(implementer)
        Master->>WS: assign_step (retry)
    end
```

## Flow 4: Worker registration and heartbeat

```mermaid
sequenceDiagram
    participant Worker as LocalWorker
    participant WS as WS Transport
    participant Server as WS Server (Master)
    participant Registry as WorkerRegistry
    participant Allowlist as AllowlistStore
    
    Worker->>WS: connect(wss://master:4318)
    WS->>Server: TLS handshake (mTLS)
    Worker->>WS: register_worker {nodeId, role, capabilities}
    WS->>Server: handleRegistration
    Server->>Allowlist: isAllowed(nodeId)
    Allowlist-->>Server: true
    Server->>Registry: register(nodeId, role, capabilities, ws)
    Server->>WS: welcome {protocol, serverNodeId}
    WS->>Worker: deliver welcome
    Worker->>Worker: set status=registered
    
    loop Every 10s (heartbeat interval)
        Worker->>WS: heartbeat {nodeId, timestamp}
        WS->>Server: handleHeartbeat
        Server->>Registry: updateLastHeartbeat(nodeId)
    end
    
    alt Missed 3 heartbeats
        Server->>Registry: markStale(nodeId)
        Server->>Master: onWorkerStale(nodeId)
        Master->>Master: reassign pending steps
    end
```

## Flow 5: Lease request and grant

```mermaid
sequenceDiagram
    participant Worker
    participant WS
    participant Server
    participant LeaseMgr as LeaseManager
    
    Worker->>WS: lease_request {workerNodeId}
    WS->>Server: handleLeaseRequest
    Server->>LeaseMgr: grant(workerNodeId)
    LeaseMgr->>LeaseMgr: generateFence(), expiresAt = now + 30s
    LeaseMgr-->>Server: {fence, expiresAt}
    Server->>WS: lease_grant {granted: true, fence, expiresAt}
    WS->>Worker: deliver
    Worker->>Worker: store lease, use for step execution
```

## Flow 6: Dogfood native (bash_background)

```mermaid
sequenceDiagram
    participant User
    participant Pi as Pi Session
    participant BG as bash_background
    participant Master as dogfood-master
    participant Worker as dogfood-worker
    participant Board as Shared Blackboard
    
    User->>Pi: /cowork-dogfood run --timeout 300
    Pi->>BG: spawn "npx tsx scripts/dogfood-native.ts run --timeout 300"
    BG->>Master: start master (--shared-dir)
    BG->>Worker: start worker (--shared-dir)
    Master->>Board: openBlackboard(sharedDir)
    Worker->>Board: openBlackboard(sharedDir)
    Master->>Master: MasterOrchestrator.startChain()
    Worker->>Worker: LocalWorker.connect()
    Master<->Worker: WS + mTLS (localhost)
    Master->>Board: putContract(ch-N, ...)
    Worker->>Board: putContract(ch-N, ...) (read)
    Master->>Board: putContract(ch-N, completed)
    BG-->>Pi: exit code
    Pi->>User: Dogfood completed
```

## Failure flows

### Worker crashes mid-step

```mermaid
sequenceDiagram
    participant Master
    participant WS
    participant Worker
    
    Master->>WS: assign_step
    WS->>Worker: deliver
    Worker->>Worker: executing...
    Note over Worker: CRASH (process exit)
    WS->>Master: connection close
    Master->>Master: onWorkerDisconnect(nodeId)
    Master->>Master: mark assignment failed
    Master->>Master: Cycle.retryStep() (if retries < 3)
    Master->>Master: assign_step to different worker
```

### Network partition

```mermaid
sequenceDiagram
    participant Master
    participant WS
    participant Worker
    
    Note over Master,Worker: Network partition
    Worker->>WS: heartbeat (fails)
    Master->>Master: HeartbeatMonitor marks stale (3 missed)
    Master->>Master: reassign worker's assignments
    Note over Master,Worker: Partition heals
    Worker->>WS: reconnect + register
    Master->>Master: onWorkerReconnect(nodeId)
    Master->>Master: worker available for new assignments
```

## Open questions

- Should there be a "graceful shutdown" flow for workers (finish current step)?
- Is there a need for step timeout enforcement (separate from chain timeout)?
- Should the master persist assignment/lease state for crash recovery?