---
title: Blackboard — flows
owner: gentle-cowork-team
sources:
  - src/blackboard.ts
  - src/gentle-cowork.ts
  - src/roles.ts
  - src/verifier.ts
verified: 6c2f540
status: current
---

# Blackboard — flows

## Flow 1: Persist contract (putContract)

```mermaid
sequenceDiagram
    participant Caller as Extension/Chain
    participant Board as Blackboard
    participant Lock as File Lock
    participant FS as Filesystem
    
    Caller->>Board: putContract(contract)
    Board->>Lock: acquire(.lock.<random>)
    Lock-->>Board: acquired
    Board->>FS: read blackboard.json
    FS-->>Board: current state
    Board->>Board: check version match
    alt Version conflict
        Board->>Lock: release
        Board-->>Caller: VERSION_CONFLICT
    else Version OK
        Board->>Board: update contract, increment version
        Board->>FS: write .blackboard.json.tmp
        Board->>FS: rename .tmp → blackboard.json
        Board->>Lock: release
        Board-->>Caller: success
    end
```

## Flow 2: Session start reload

```mermaid
sequenceDiagram
    participant Pi as Pi Session
    participant Ext as gentle-cowork extension
    participant Board as Blackboard
    participant FS as Filesystem
    
    Pi->>Ext: session_start event
    Ext->>Board: openBlackboard(cwd)
    Board->>FS: read blackboard.json
    FS-->>Board: JSON content
    Board->>Board: parse, validate, rebuild contracts map
    Board-->>Ext: Blackboard instance
    Ext->>Ext: recompute counters (gc, vc, ch)
    Ext->>Ext: set lastContract (in_progress or last)
    Ext->>Ext: log restored count
```

## Flow 3: Chain execution with persistence

```mermaid
sequenceDiagram
    participant User
    participant Ext as Extension
    participant Board as Blackboard
    participant Chain as runChain
    participant Planner as cowork-planner
    participant Impl as cowork-implementer
    participant Verifier as cowork-verifier
    
    User->>Ext: /cowork-chain
    Ext->>Board: putContract(ch-N, in_progress)
    Board-->>Ext: persisted
    Ext->>Chain: runChain(objective, specRef)
    Chain->>Planner: spawn, send plan prompt
    Planner-->>Chain: plan (steps[])
    Chain->>Board: putContract(ch-N, in_progress, artifacts:[plan])
    loop For each step
        Chain->>Impl: spawn, send step prompt
        Impl-->>Chain: artifact summary
        Chain->>Verifier: spawn, send verify prompt
        Verifier-->>Chain: verdict (APPROVE/CHANGES)
        Chain->>Board: putContract(ch-N, in_progress, artifacts:[...])
        alt CHANGES and retries < 3
            Chain->>Impl: retry step
        else APPROVE or max retries
            break
        end
    end
    alt All steps APPROVE
        Chain->>Board: putContract(ch-N, completed, artifacts:[final])
    else Max retries / error
        Chain->>Board: putContract(ch-N, failed)
    end
    Ext->>User: Chain completed/failed
```

## Flow 4: Verification command

```mermaid
sequenceDiagram
    participant User
    participant Ext as Extension
    participant Board as Blackboard
    participant Verifier as runVerifier
    participant Native as gentle-shell native review
    
    User->>Ext: /cowork-verify
    Ext->>Board: putContract(vc-N, in_progress)
    Board-->>Ext: persisted
    Ext->>Verifier: runVerifier(prompt, contractId)
    Verifier->>Native: review.start(lenses=[readability, reliability])
    Native-->>Verifier: lineageId, consent?
    alt Consent required
        Verifier->>Native: answerConsent(granted)
    end
    Verifier->>Native: captureResult(verification result)
    Native-->>Verifier: acknowledged
    Verifier-->>Ext: verdict (APPROVE/CHANGES)
    Ext->>Board: putContract(vc-N, completed/failed, artifacts:[verdict])
    Board-->>Ext: persisted
    Ext->>User: Verifier verdict
```

## Flow 5: Delegation interception

```mermaid
sequenceDiagram
    participant Pi as Pi Session
    participant Ext as Extension (tool_call hook)
    participant Board as Blackboard
    participant Chain as runDelegatedChain
    
    Pi->>Ext: tool_call(delegate, {reason, objective, scope, criteria, specRef})
    alt No named reason
        Ext-->>Pi: (allow native delegation)
    else Named reason exists
        Ext->>Board: putContract(gc-N, in_progress)
        Board-->>Ext: persisted
        Ext->>Chain: runDelegatedChain(gc-N)
        Chain-->>Ext: (async) result
        Ext->>Pi: block=true, reason="role orchestration applied"
        Pi->>User: Session message with chain result
    end
```

## Flow 6: Multi-node master/worker registration

```mermaid
sequenceDiagram
    participant Master as Master Pi session
    participant WS as WS Server
    participant Allowlist as AllowlistStore
    participant Worker as Worker Pi session
    
    Master->>Allowlist: addWorker(nodeId, capabilities)
    Worker->>WS: TLS handshake (mTLS)
    Worker->>WS: register {nodeId, role, capabilities}
    WS->>Allowlist: isAllowed(nodeId)
    Allowlist-->>WS: true
    WS->>Worker: welcome {protocol, serverNodeId}
    WS->>Master: (internal) worker registered
```

## Concurrency scenarios

| Scenario | Handling |
|---|---|
| Two chains try to update same contract | Version conflict → second retries with fresh read |
| Chain and command update simultaneously | File lock serializes; version check catches stale reads |
| Daemon restarts mid-chain | `session_start` reloads board; `lastContract` points to `in_progress` chain |
| Worker sends stale lease fence | `isTimestampFresh` rejects; worker must re-request lease |

## Flow 7: Add decision node and edge

```mermaid
sequenceDiagram
    participant User
    participant Ext as Extension
    participant Board as Blackboard
    participant Lock as File Lock
    participant FS as Filesystem
    
    User->>Ext: /cowork-decision add-node
    Ext->>Board: addDecision(node)
    Board->>Lock: acquire(.lock.<random>)
    Lock-->>Board: acquired
    Board->>FS: read blackboard.json
    FS-->>Board: current state
    Board->>Board: validateDecisionNode(node)
    Board->>Board: add node to decisions.nodes
    Board->>Board: increment graph version
    Board->>FS: write .blackboard.json.tmp
    Board->>FS: rename .tmp -> blackboard.json
    Board->>Lock: release
    Board-->>Ext: success
    Ext->>User: Decision node added
```

```mermaid
sequenceDiagram
    participant User
    participant Ext as Extension
    participant Board as Blackboard
    participant Lock as File Lock
    participant FS as Filesystem
    
    User->>Ext: /cowork-decision add-edge
    Ext->>Board: addDecisionEdge(edge)
    Board->>Lock: acquire(.lock.<random>)
    Lock-->>Board: acquired
    Board->>FS: read blackboard.json
    FS-->>Board: current state
    Board->>Board: validateDecisionEdge(edge, nodeIds)
    Board->>Board: wouldCreateCycle(graph + edge)
    alt Cycle detected
        Board->>Lock: release
        Board-->>Ext: CYCLE_DETECTED
    else No cycle
        Board->>Board: add edge to decisions.edges
        Board->>Board: increment graph version
        Board->>FS: write .blackboard.json.tmp
        Board->>FS: rename .tmp -> blackboard.json
        Board->>Lock: release
        Board-->>Ext: success
    end
    Ext->>User: Decision edge added
```

## Flow 8: Add tech debt node and edge

```mermaid
sequenceDiagram
    participant User
    participant Ext as Extension
    participant Board as Blackboard
    participant Lock as File Lock
    participant FS as Filesystem
    
    User->>Ext: /cowork-debt add-node
    Ext->>Board: addTechDebt(node)
    Board->>Lock: acquire(.lock.<random>)
    Lock-->>Board: acquired
    Board->>FS: read blackboard.json
    FS-->>Board: current state
    Board->>Board: validateTechDebtNode(node)
    Board->>Board: add node to techDebt.nodes
    Board->>Board: increment graph version
    Board->>FS: write .blackboard.json.tmp
    Board->>FS: rename .tmp -> blackboard.json
    Board->>Lock: release
    Board-->>Ext: success
    Ext->>User: Tech debt node added
```

```mermaid
sequenceDiagram
    participant User
    participant Ext as Extension
    participant Board as Blackboard
    participant Lock as File Lock
    participant FS as Filesystem
    
    User->>Ext: /cowork-debt add-edge
    Ext->>Board: addTechDebtEdge(edge)
    Board->>Lock: acquire(.lock.<random>)
    Lock-->>Board: acquired
    Board->>FS: read blackboard.json
    FS-->>Board: current state
    Board->>Board: validateTechDebtEdge(edge, nodeIds)
    Board->>Board: wouldCreateTechDebtCycle(graph + edge)
    alt Cycle detected
        Board->>Lock: release
        Board-->>Ext: CYCLE_DETECTED
    else No cycle
        Board->>Board: add edge to techDebt.edges
        Board->>Board: increment graph version
        Board->>FS: write .blackboard.json.tmp
        Board->>FS: rename .tmp -> blackboard.json
        Board->>Lock: release
        Board-->>Ext: success
    end
    Ext->>User: Tech debt edge added
```

## Flow 9: Query tech debt

```mermaid
sequenceDiagram
    participant User
    participant Ext as Extension
    participant Board as Blackboard
    
    User->>Ext: /cowork-debt query
    Ext->>Board: queryDebt(filters)
    Board-->>Ext: filtered TechDebtNode[]
    Ext->>User: List of matching tech debt items
```

## Open questions

- Should there be a "recovery" flow for `in_progress` contracts after crash?
- Is there a need for contract expiration/TTL cleanup?
- Should the blackboard emit events for external monitoring?
- Should there be a `updateDecisionState` API for explicit state transitions?
