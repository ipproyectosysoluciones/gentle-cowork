---
title: Verifier — flows
owner: gentle-cowork-team
sources:
  - src/verifier.ts
  - docs/verify-alignment.md
  - src/roles.ts
verified: e04b202
status: current
---

# Verifier — flows

## Flow 1: runNativeVerify (main flow)

```mermaid
sequenceDiagram
    participant Chain as runChain
    participant Verifier as runNativeVerify
    participant CLI as NativeReviewCLI
    participant Native as gentle-shell native review
    participant Types as src/types.ts
    
    Chain->>Verifier: runNativeVerify(contractId, specRef, cwd)
    Verifier->>CLI: createNativeReviewCli()
    Verifier->>CLI: start({lenses: [readability, reliability], lensesReason, cwd, projection: "workspace", agent: "pi"})
    CLI->>Native: review.start
    Native-->>CLI: {lineageId, action, nextTransition, raw}
    
    alt Consent required
        CLI->>Native: answerConsent({consent: raw.consent_envelope, answer: "granted"})
        Native-->>CLI: {kind: "granted"}
    end
    
    Verifier->>Types: read src/types.ts
    Verifier->>Verifier: runPhase1TypeVerification(cwd)
    Note over Verifier: S1: TaskContract.specRef: string\nS2: CoworkRole = exactly 3 values
    
    Verifier->>CLI: captureResult({lineageId, argumentTokens: [...], resultDocument: JSON.stringify({...})})
    CLI->>Native: review.finalize (via captureResult)
    Native-->>CLI: {acknowledged: true, ...}
    
    Verifier-->>Chain: VerifyVerdict {outcome, requirements, report}
```

## Flow 2: runPhase1TypeVerification (S1/S2 checks)

```mermaid
sequenceDiagram
    participant Verifier
    participant FS as Filesystem
    participant AST as TypeScript AST
    
    Verifier->>FS: readFile("src/types.ts")
    FS-->>Verifier: source code
    Verifier->>AST: parse source
    
    %% S1: TaskContract.specRef
    Verifier->>AST: find InterfaceDeclaration "TaskContract"
    AST-->>Verifier: interface node
    Verifier->>AST: find Property "specRef"
    alt Found + type === "string"
        Verifier->>Verifier: S1 = pass
    else Missing or wrong type
        Verifier->>Verifier: S1 = fail
    end
    
    %% S2: CoworkRole
    Verifier->>AST: find TypeAlias/Enum "CoworkRole"
    AST-->>Verifier: type node
    Verifier->>AST: extract union members / enum values
    alt Exactly ["planner", "implementer", "verifier"]
        Verifier->>Verifier: S2 = pass
    else Different members
        Verifier->>Verifier: S2 = fail
    end
    
    Verifier-->>Verifier: return {outcome, requirements, report}
```

## Flow 3: Verification in chain context

```mermaid
sequenceDiagram
    participant Chain as runChain
    participant Verifier as runNativeVerify
    participant Board as Blackboard
    
    Chain->>Verifier: runNativeVerify(contractId, specRef, cwd)
    Verifier-->>Chain: VerifyVerdict
    
    alt APPROVE
        Chain->>Board: putContract(ch-N, in_progress, artifacts:[verdict])
        Chain->>Chain: continue to next step
    else CHANGES
        Chain->>Board: putContract(ch-N, in_progress, retryCount+1, artifacts:[verdict])
        Chain->>Chain: retryCount++
        alt retryCount < 3
            Chain->>Chain: re-assign same step to implementer
        else retryCount >= 3
            Chain->>Board: putContract(ch-N, failed)
            Chain->>Chain: fail chain
        end
    end
```

## Flow 4: /cowork-verify command (standalone)

```mermaid
sequenceDiagram
    participant User
    participant Ext as gentle-cowork extension
    participant Verifier as runVerifier (legacy)
    participant Board as Blackboard
    
    User->>Ext: /cowork-verify
    Ext->>Board: putContract(vc-N, in_progress)
    Ext->>Verifier: runVerifier({prompt, contractId, rpc, timeoutMs})
    Note over Verifier: Legacy custom subagent\n(cowork-verifier agent)
    Verifier-->>Ext: VerifyVerdict
    Ext->>Board: putContract(vc-N, completed/failed, artifacts:[verdict])
    Ext->>User: "Verifier verdict: APPROVE — S1:pass, S2:pass"
```

## Flow 5: Native review consent handling

```mermaid
sequenceDiagram
    participant Verifier
    participant CLI
    participant Native
    participant Human as Human (Pi UI)
    
    Verifier->>CLI: start({...})
    CLI->>Native: review.start
    Native-->>CLI: {action: "consent_required", raw: {consent_envelope}}
    
    Note over Verifier: Current impl auto-grants:\nanswerConsent({answer: "granted"})
    
    alt Production (should surface to human)
        CLI->>Human: Show consent envelope (risk, lenses, effects)
        Human->>CLI: Grant/Decline
        CLI->>Native: answerConsent({consentBinding, answer})
    else Current (auto-grant)
        CLI->>Native: answerConsent({answer: "granted"})
    end
    
    Native-->>CLI: {kind: "granted"} or {kind: "declined"}
```

## Failure flows

| Failure point | Result | Contract state |
|---|---|---|
| `review.start` fails | `VerifierProtocolError` | `failed` |
| Consent declined | `VerifierProtocolError` | `failed` |
| S1 type check fails | `CHANGES` verdict | `in_progress` (retry) |
| S2 type check fails | `CHANGES` verdict | `in_progress` (retry) |
| `captureResult` fails | `VerifierProtocolError` | `failed` |
| Acknowledgement fails | `VerifierProtocolError` | `failed` |

## Open questions

- Should consent be interactive in production (not auto-granted)?
- Is there a need for verification result caching (avoid re-reviewing same code)?
- Should the verifier support custom lenses beyond readability/reliability?