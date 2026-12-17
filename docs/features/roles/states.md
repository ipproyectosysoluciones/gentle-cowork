---
title: Roles — states
owner: gentle-cowork-team
sources:
  - src/roles.ts
  - src/verifier.ts
  - src/subagent.ts
  - src/gentle-cowork.ts
verified: 6c2f540
status: current
---

# Roles — states

## Chain execution state (runChain)

```mermaid
stateDiagram-v2
    [*] --> planning : runChain()
    planning --> implementing : planner returns plan
    implementing --> verifying : implementer returns artifact
    verifying --> implementing : CHANGES (retries < 3)
    verifying --> completed : APPROVE
    verifying --> failed : CHANGES (retries >= 3) or error
    implementing --> failed : implementer error/timeout
    planning --> failed : planner error/timeout
    completed --> [*]
    failed --> [*]
```

## Subagent lifecycle (per role)

```mermaid
stateDiagram-v2
    [*] --> spawning : createRpcSubagent()
    spawning --> connecting : pi --mode rpc process started
    connecting --> awaiting_ready : RPC connection established
    awaiting_ready --> ready : readiness signal received
    ready --> executing : send prompt
    executing --> completed : response received
    executing --> failed : timeout / process exit / RPC error
    ready --> failed : readiness timeout (30s)
    completed --> [*]
    failed --> [*]
```

## Verifier verdict states

```mermaid
stateDiagram-v2
    [*] --> verifying : runVerifier / runNativeVerify
    verifying --> native_review : runNativeVerify starts review
    native_review --> awaiting_consent : consent_required
    awaiting_consent --> capturing : consent granted
    awaiting_consent --> failed : consent declined
    capturing --> evaluating : captureResult sent
    evaluating --> APPROVE : all S# pass
    evaluating --> CHANGES : any S# fail
    evaluating --> failed : protocol error
    APPROVE --> [*]
    CHANGES --> [*]
    failed --> [*]
```

## Code that performs transitions

| Transition | Code | Notes |
|---|---|---|
| `planning` → `implementing` | `src/roles.ts:runChain` → planner returns | Plan parsed, first step queued |
| `implementing` → `verifying` | `runChain` → implementer returns | Artifact stored, verifier spawned |
| `verifying` → `implementing` | `runChain` → `CHANGES` + `retries < 3` | `Cycle.retryStep()` |
| `verifying` → `completed` | `runChain` → `APPROVE` | All steps done |
| `verifying` → `failed` | `runChain` → `CHANGES` + `retries >= 3` | Max retries exceeded |
| `spawning` → `connecting` | `src/subagent.ts:createRpcSubagent` | Child process spawn |
| `connecting` → `awaiting_ready` | `SubagentRpc` constructor | RPC handshake |
| `awaiting_ready` → `ready` | `SubagentRpc.waitReady()` | `READINESS_ATTEMPTS × DELAY` |
| `awaiting_ready` → `failed` | `waitReady()` timeout | 30s default |
| `ready` → `executing` | `SubagentRpc.send()` | Prompt sent |
| `executing` → `completed` | `SubagentRpc` receives response | Parsed as verdict/artifact |
| `executing` → `failed` | Timeout / process exit / RPC error | `VERIFY_TIMEOUT_MS` / `CHAIN_TIMEOUT_MS` |
| `verifying` → `native_review` | `src/verifier.ts:runNativeVerify` | `cli.start()` |
| `native_review` → `awaiting_consent` | `startResult.action === "consent_required"` | Human must grant |
| `awaiting_consent` → `capturing` | `cli.answerConsent("granted")` | Continues review |
| `capturing` → `evaluating` | `cli.captureResult()` | Submits verification |
| `evaluating` → `APPROVE`/`CHANGES` | `runPhase1TypeVerification()` | S1/S2 type checks |

## Findings (code vs diagram)

> Inferred: The `runChain` function manages the overall chain state machine implicitly through its loop; there's no explicit state variable. The diagram makes it explicit.

> Inferred: Subagent readiness uses a polling mechanism (15 attempts × 2s = 30s max). The `ready` state is when the subagent signals it's ready to receive prompts.

> Inferred: Native review consent is a blocking wait in the current implementation (auto-grants). In production, this should surface to the human.

## Open questions

- Should there be a `paused` state for human-in-the-loop approval between steps?
- Is the 30s readiness timeout sufficient for all model sizes?
- Should verifier have a `partial` state (some S# pass, some untested)?