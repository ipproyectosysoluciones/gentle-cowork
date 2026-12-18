---
title: Roles — flows
owner: gentle-cowork-team
sources:
  - src/roles.ts
  - src/verifier.ts
  - src/subagent.ts
  - src/gentle-cowork.ts
  - agents/cowork-planner.md
  - agents/cowork-implementer.md
  - agents/cowork-verifier.md
verified: 6c2f540
status: current
---

# Roles — flows

## Flow 1: Full chain execution (runChain)

```mermaid
sequenceDiagram
    participant User
    participant Chain as runChain
    participant Planner as cowork-planner
    participant Impl as cowork-implementer
    participant Verifier as cowork-verifier
    participant Board as Blackboard
    
    User->>Chain: runChain(objective, specRef)
    Chain->>Board: putContract(ch-N, in_progress)
    
    %% Planning phase
    Chain->>Planner: spawn subagent
    Planner->>Planner: read specRef (odd/tasks/...)
    Planner->>Planner: decompose objective
    Planner-->>Chain: plan (steps[])
    Chain->>Board: putContract(ch-N, in_progress, artifacts:[plan])
    
    %% Loop through steps
    loop For each step in plan
        Chain->>Impl: spawn subagent (role=implementer)
        Impl->>Impl: read step, scope, criteria, spec
        Impl->>Impl: execute (scoped write)
        Impl-->>Chain: ArtifactSummary
        Chain->>Board: putContract(ch-N, in_progress, artifacts:[...])
        
        Chain->>Verifier: spawn subagent (role=verifier)
        Verifier->>Verifier: read artifacts, spec S#
        Verifier->>Verifier: runNativeVerify (native review)
        Verifier-->>Chain: VerifyVerdict (APPROVE/CHANGES)
        Chain->>Board: putContract(ch-N, in_progress, artifacts:[...])
        
        alt CHANGES
            Chain->>Chain: retryCount++
            alt retryCount < 3
                Chain->>Impl: retry same step
            else retryCount >= 3
                Chain->>Board: putContract(ch-N, failed)
                break
            end
        else APPROVE
            continue
        end
    end
    
    %% Completion
    Chain->>Board: putContract(ch-N, completed, artifacts:[final])
    Chain-->>User: {status: "completed", steps: [...]}
```

## Flow 2: Planner subagent execution

```mermaid
sequenceDiagram
    participant Chain
    participant Subagent as createRpcSubagent
    participant Planner as cowork-planner (pi --mode rpc)
    
    Chain->>Subagent: createRpcSubagent({cwd, provider, model})
    Subagent->>Planner: spawn pi --mode rpc
    Planner->>Planner: start RPC server
    Subagent->>Planner: RPC handshake
    Planner-->>Subagent: readiness signal
    Subagent-->>Chain: SubagentRpc (ready)
    
    Chain->>Planner: send(plannerPrompt)
    Planner->>Planner: read specRef
    Planner->>Planner: analyze objective
    Planner->>Planner: create plan steps
    Planner-->>Chain: response (plan JSON)
    Chain->>Chain: parse plan, validate structure
```

## Flow 3: Implementer subagent execution

```mermaid
sequenceDiagram
    participant Chain
    participant Subagent as createRpcSubagent
    participant Impl as cowork-implementer (pi --mode rpc)
    
    Chain->>Subagent: createRpcSubagent({cwd, provider, model})
    Subagent->>Impl: spawn pi --mode rpc
    Impl->>Impl: start RPC server
    Subagent->>Impl: RPC handshake
    Impl-->>Subagent: readiness signal
    Subagent-->>Chain: SubagentRpc (ready)
    
    Chain->>Impl: send(implementerPrompt + step context)
    Impl->>Impl: read step.objective, scope, criteria
    Impl->>Impl: read specRef for context
    Impl->>Impl: execute changes (scoped write)
    Impl->>Impl: run tests if specified
    Impl-->>Chain: ArtifactSummary
    Chain->>Chain: validate artifact structure
```

## Flow 4: Verifier with native review (runNativeVerify)

```mermaid
sequenceDiagram
    participant Chain
    participant Verifier as runNativeVerify
    participant CLI as NativeReviewCLI
    participant Native as gentle-shell native review
    
    Chain->>Verifier: runNativeVerify(contractId, specRef, cwd)
    Verifier->>CLI: createNativeReviewCli()
    Verifier->>CLI: start({lenses: [readability, reliability], lensesReason, cwd})
    CLI->>Native: review.start
    Native-->>CLI: {lineageId, action, nextTransition}
    
    alt Consent required
        CLI->>Native: answerConsent(granted)
        Native-->>CLI: acknowledged
    end
    
    Verifier->>Verifier: runPhase1TypeVerification(cwd)
    Note over Verifier: Checks S1: TaskContract.specRef exists\nChecks S2: CoworkRole enum = 3 values
    
    Verifier->>CLI: captureResult({lineageId, resultDocument})
    CLI->>Native: review.finalize (via captureResult)
    Native-->>CLI: acknowledged (authority burned)
    
    Verifier-->>Chain: VerifyVerdict {outcome, requirements, report}
```

## Flow 5: Legacy verifier (runVerifier - deprecated)

```mermaid
sequenceDiagram
    participant Chain
    participant Verifier as runVerifier
    participant Subagent as createRpcSubagent
    participant VerifierAgent as cowork-verifier (pi --mode rpc)
    
    Chain->>Verifier: runVerifier({prompt, contractId, rpc, timeoutMs})
    Verifier->>Subagent: createRpcSubagent
    Subagent->>VerifierAgent: spawn pi --mode rpc
    VerifierAgent-->>Subagent: readiness
    Subagent-->>Verifier: SubagentRpc
    
    Verifier->>VerifierAgent: send(verifyPrompt with S# list)
    VerifierAgent->>VerifierAgent: read artifacts, check each S#
    VerifierAgent-->>Chain: raw response
    Verifier->>Verifier: parseVerifyVerdict(response)
    Verifier-->>Chain: VerifyVerdict
```

## Flow 6: CHANGES retry loop

```mermaid
sequenceDiagram
    participant Chain
    participant Impl as cowork-implementer
    participant Verifier as cowork-verifier
    participant Board as Blackboard
    
    Chain->>Verifier: verify step artifact
    Verifier-->>Chain: CHANGES (requirements: S1 fail, S2 pass)
    Chain->>Board: putContract(ch-N, in_progress, retryCount: 1)
    
    Chain->>Impl: retry step (with CHANGES feedback)
    Impl->>Impl: read previous artifact + CHANGES report
    Impl->>Impl: fix issues
    Impl-->>Chain: new ArtifactSummary
    
    Chain->>Verifier: verify new artifact
    Verifier-->>Chain: APPROVE
    Chain->>Board: putContract(ch-N, in_progress, retryCount: 1)
    Chain->>Chain: continue to next step
```

## Flow 7: Delegation interception → chain

```mermaid
sequenceDiagram
    participant Pi as Pi Session
    participant Hook as tool_call hook
    participant Chain as runDelegatedChain
    participant Board as Blackboard
    
    Pi->>Hook: tool_call(delegate, {reason, objective, scope, criteria, specRef})
    Hook->>Hook: check GENTLE_COWORK_ROLE != "1"
    Hook->>Hook: check namedReason !== ""
    Hook->>Board: putContract(gc-N, in_progress)
    Hook->>Chain: runDelegatedChain(gc-N, objective, specRef)
    Hook-->>Pi: block=true, reason="role orchestration applied"
    
    par Async chain execution
        Chain->>Chain: runChain(objective, specRef)
        Chain->>Board: putContract(gc-N, completed/failed)
        Chain->>Pi: session message (chain result)
    end
```

## Failure handling

| Failure point | Handling |
|---|---|
| Planner timeout/spawn fail | Chain fails, contract → `failed` |
| Implementer timeout/spawn fail | Chain fails, contract → `failed` |
| Verifier timeout/spawn fail | Chain fails, contract → `failed` |
| Native review consent declined | Verifier fails, contract → `failed` |
| Native review protocol error | Verifier fails, contract → `failed` |
| CHANGES × 3 | Chain fails, contract → `failed` |
| Subagent process crash | RPC error → chain fails, contract → `failed` |

## Open questions

- Should planner support parallel step generation (independent steps)?
- Is there a need for implementer to run tests automatically and include results in artifact?
- Should verifier support incremental verification (only changed files)?