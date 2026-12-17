---
title: Verifier — states
owner: gentle-cowork-team
sources:
  - src/verifier.ts
  - docs/verify-alignment.md
verified: 6c2f540
status: current
---

# Verifier — states

## runNativeVerify lifecycle

```mermaid
stateDiagram-v2
    [*] --> starting : runNativeVerify()
    starting --> review_started : cli.start() success
    review_started --> consent_required : action=consent_required
    review_started --> verifying : action=started (no consent)
    consent_required --> verifying : answerConsent(granted)
    consent_required --> failed : answerConsent(declined)
    verifying --> capturing : runPhase1TypeVerification()
    capturing --> acknowledging : cli.captureResult()
    acknowledging --> completed : acknowledged (authority burned)
    acknowledging --> failed : protocol error
    completed --> [*] : returns VerifyVerdict
    failed --> [*] : throws VerifierProtocolError
```

## Native review states (from gentle-pi)

```mermaid
stateDiagram-v2
    [*] --> review_ready : review.start
    review_ready --> awaiting_consent : consent required
    review_ready --> approved : no consent, auto-approve
    awaiting_consent --> approved : consent granted
    awaiting_consent --> escalated : consent declined
    approved --> acknowledged : captureResult + acknowledgeApproved
    escalated --> [*]
    acknowledged --> [*]
```

## runPhase1TypeVerification states

```mermaid
stateDiagram-v2
    [*] --> reading_types : read src/types.ts
    reading_types --> checking_s1 : parse AST
    checking_s1 --> checking_s2 : S1 result
    checking_s2 --> completed : S2 result
    completed --> [*] : returns {outcome, requirements}
    
    checking_s1 --> failed : S1 fail
    checking_s2 --> failed : S2 fail
    failed --> [*] : returns {outcome: CHANGES, ...}
```

## Code that performs transitions

| Transition | Code | Notes |
|---|---|---|
| `starting` → `review_started` | `src/verifier.ts:runNativeVerify` → `cli.start()` | Lenses: readability + reliability |
| `review_started` → `consent_required` | `startResult.action === "consent_required"` | Human decision needed |
| `review_started` → `verifying` | `startResult.action === "started"` | No consent needed |
| `consent_required` → `verifying` | `cli.answerConsent({answer: "granted"})` | Auto-grants in current impl |
| `consent_required` → `failed` | `cli.answerConsent({answer: "declined"})` | Throws VerifierProtocolError |
| `verifying` → `capturing` | `runPhase1TypeVerification(cwd)` | S1/S2 type checks |
| `capturing` → `acknowledging` | `cli.captureResult({lineageId, resultDocument})` | Submits verification |
| `acknowledging` → `completed` | `captureResult` returns acknowledged | Authority burned |
| `acknowledging` → `failed` | Protocol error in captureResult | Throws VerifierProtocolError |

## Findings (code vs diagram)

> Inferred: Current implementation auto-grants consent (`answer: "granted"`). In production, this should surface to the human via the Pi UI.

> Inferred: The native review `review.finalize` is achieved via `captureResult` + the acknowledgement that follows. There's no separate `review.finalize` call.

> Inferred: `runPhase1TypeVerification` runs synchronously after review starts but before captureResult. It does the actual S1/S2 checks.

## Open questions

- Should consent be surfaced to human in production (not auto-granted)?
- Is there a need for a `partial` outcome (some S# pass, some fail)?
- Should verification include dynamic/runtime checks beyond static types?