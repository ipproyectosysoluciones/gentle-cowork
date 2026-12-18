---
title: Dogfood — flows
owner: gentle-cowork-team
sources:
  - scripts/dogfood-native.ts
  - scripts/dogfood-master.ts
  - scripts/dogfood-worker.ts
  - scripts/dogfood-common.ts
verified: 6c2f540
status: current
---

# Dogfood — flows

## Flow 1: Native dogfood run (dogfood-native.ts)

```mermaid
sequenceDiagram
    participant User
    participant Pi as Pi Session
    participant BG as bash_background
    participant Master as dogfood-master (tsx)
    participant Worker as dogfood-worker (tsx)
    participant Shared as Shared Directory
    
    User->>Pi: /cowork-dogfood run --timeout 300
    Pi->>BG: spawn "npx tsx scripts/dogfood-native.ts run --timeout 300"
    BG->>Master: spawn master process
    BG->>Worker: spawn worker process
    
    par Master process
        Master->>Shared: write allowlist.json (test worker)
        Master->>Shared: copy ca.pem
        Master->>Master: startServer() on TEST_PORT
        Master->>Master: MasterOrchestrator.startChain()
        Master->>Shared: putContract(ch-N, in_progress)
        Master->>Worker: (via WS) assign_step
        Worker->>Master: (via WS) step_result
        Master->>Shared: putContract(ch-N, completed)
        Master->>Master: stopServer()
    and Worker process
        Worker->>Shared: read blackboard.json
        Worker->>Worker: LocalWorker.connect(localhost:TEST_PORT)
        Worker->>Master: register_worker
        Master->>Worker: welcome
        Worker->>Worker: idle (waiting)
        Worker->>Worker: execute assigned steps
        Worker->>Master: step_result
    end
    
    BG-->>Pi: job exit codes
    Pi->>User: Dogfood completed/failed
```

## Flow 2: Master process detail

```mermaid
sequenceDiagram
    participant Master as dogfood-master.ts
    participant Server as WS Server (zero-trust)
    participant Allowlist as AllowlistStore
    participant Orchestrator as MasterOrchestrator
    participant Board as Blackboard
    
    Master->>Server: startServer({port: TEST_PORT})
    Server-->>Master: listening
    Master->>Allowlist: addWorker("dogfood-worker", ["implementer", "verifier"])
    Master->>Board: openBlackboard(sharedDir)
    Master->>Orchestrator: new MasterOrchestrator({blackboard, ...})
    Master->>Orchestrator: startChain(objective, specRef)
    
    loop Chain execution
        Orchestrator->>Board: putContract(ch-N, in_progress)
        Orchestrator->>Server: assign_step to worker
        Server->>Worker: (WS) deliver
        Worker->>Server: (WS) step_result
        Server->>Orchestrator: handleStepResult()
        Orchestrator->>Board: putContract(ch-N, in_progress/completed)
    end
    
    Master->>Server: stopServer()
    Master->>Master: exit(0)
```

## Flow 3: Worker process detail

```mermaid
sequenceDiagram
    participant Worker as dogfood-worker.ts
    participant LocalWorker as LocalWorker
    participant WS as WS Client
    participant Server as WS Server (Master)
    participant Subagent as pi --mode rpc
    participant Board as Blackboard
    
    Worker->>Board: openBlackboard(sharedDir)
    Worker->>LocalWorker: new LocalWorker({blackboard, ...})
    Worker->>LocalWorker: connect(wss://localhost:TEST_PORT)
    LocalWorker->>WS: new WebSocket()
    WS->>Server: TLS handshake (mTLS)
    LocalWorker->>WS: register_worker {nodeId: "dogfood-worker", role: "worker", capabilities: [...]}
    Server->>LocalWorker: welcome
    LocalWorker->>LocalWorker: status = registered
    
    loop While connected
        Server->>WS: assign_step
        WS->>LocalWorker: handleAssignStep()
        LocalWorker->>Subagent: spawn subagent (role=implementer/verifier)
        Subagent-->>LocalWorker: artifact/verdict
        LocalWorker->>WS: step_result
        WS->>Server: deliver
    end
    
    Worker->>Worker: exit(0)
```

## Flow 4: Two-terminal dogfood (explicit)

```mermaid
sequenceDiagram
    participant Terminal1 as Terminal 1
    participant Terminal2 as Terminal 2
    participant Master as npm run dogfood:master
    participant Worker as npm run dogfood:worker
    participant Shared as Shared Directory
    
    Terminal1->>Master: --shared-dir /tmp/x
    Terminal2->>Worker: --shared-dir /tmp/x
    
    Master->>Shared: write allowlist, ca.pem
    Master->>Master: startServer(), startChain()
    Worker->>Shared: read blackboard
    Worker->>Worker: connect(), register()
    Master<->Worker: WS + mTLS
    Master->>Shared: putContract(ch-N, ...)
    Worker->>Shared: read contracts
    Master->>Shared: putContract(ch-N, completed)
```

## Flow 5: Extension command triggering native dogfood

```mermaid
sequenceDiagram
    participant User
    participant Ext as gentle-cowork extension
    participant Pi as Pi Session
    participant BG as bash_background
    
    User->>Ext: /cowork-dogfood run --timeout 300
    Ext->>Ext: Parse args, build command
    Ext->>Pi: Show command to run manually
    Note over Ext: Current impl shows command\nbut doesn't auto-execute BG
    User->>Pi: Run shown command
    Pi->>BG: bash_background {command, label, cwd}
    BG-->>Pi: Job ID
    Pi->>User: Job started, check logs
```

## Failure flows

| Failure | Detection | Handling |
|---|---|---|
| Master WS server fails to start | Port in use / cert error | Master exits non-zero → dogfood-native fails |
| Worker can't connect | TLS handshake fail / connection refused | Worker exits non-zero → dogfood-native fails |
| Chain times out | `CHAIN_TIMEOUT_MS` (900s) | Master marks failed, exits non-zero |
| Worker registration denied | Not in allowlist | Worker exits non-zero |
| Blackboard version conflict | Concurrent writes | Retry with backoff (built into blackboard) |

## Open questions

- Should `dogfood-native.ts` actually execute the `bash_background` jobs instead of just printing the command?
- Is there a need for dogfood to run in CI (GitHub Actions)?
- Should dogfood test the CHANGES retry loop explicitly?
- Is the 300s timeout sufficient for full chain execution?