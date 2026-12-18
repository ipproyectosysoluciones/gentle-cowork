---
title: Verifier — native review integration
owner: gentle-cowork-team
sources:
  - src/verifier.ts
  - src/verifier.test.ts
  - docs/verify-alignment.md
  - agents/cowork-verifier.md
verified: e04b202
status: current
---

# Verifier

The **verifier** validates changes against ODD spec requirements (S#) using **gentle-shell native review integration** (`review.start`/`review.finalize` with lenses `review-readability` + `review-reliability`). It replaces the legacy custom `runVerifier` subagent approach.

## Purpose

- Verify ODD spec requirements S1/S2 against `src/types.ts`
- Use native review lenses instead of custom subagent parsing
- Emit `APPROVE` or `CHANGES` verdict per requirement
- Integrate with chain retry loop (max 3 CHANGES)

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph verifier["Verifier Module"]
        runNativeVerify["runNativeVerify\n(main entry)"]
        runPhase1TypeVerification["runPhase1TypeVerification\nS1/S2 type checks"]
        nativeCLI["NativeReviewCLI\ncreateNativeReviewCli()"]
    end
    
    subgraph native["gentle-shell Native Review"]
        reviewStart["review.start\nlenses: readability + reliability"]
        reviewCapture["captureResult\nreview.finalize equivalent"]
        reviewAck["acknowledgeApproved\nauthority burned"]
    end
    
    subgraph spec["ODD Spec"]
        specRef["odd/tasks/<feature>.md\n## Specs (S1, S2...)"]
    end
    
    runNativeVerify --> nativeCLI
    nativeCLI --> reviewStart
    reviewStart --> reviewCapture
    reviewCapture --> reviewAck
    runNativeVerify --> runPhase1TypeVerification
    runPhase1TypeVerification -.->|"reads"| specRef
```

| Component | Responsibility | Code |
|---|---|---|
| `runNativeVerify` | Main entry: orchestrates native review + type verification | `src/verifier.ts:runNativeVerify` |
| `runPhase1TypeVerification` | Core S1/S2 checks against `src/types.ts` | `src/verifier.ts:runPhase1TypeVerification` |
| `NativeReviewCLI` | Wrapper for gentle-pi native review CLI | `gentle-pi` (native) |
| `runVerifier` | **Deprecated** - legacy custom subagent verifier | `src/verifier.ts:runVerifier` |

## Depends on / used by

- **Uses:** `gentle-pi` native review CLI, `src/types.ts` (S1/S2), `docs/verify-alignment.md` (mapping)
- **Used by:** `src/roles.ts:runChain`, `src/gentle-cowork.ts:VERIFY_COMMAND`

## See also

[Data](data.md) · [States](states.md) · [Flows](flows.md) · [Roles](../roles/README.md) · [Verify Alignment](../../verify-alignment.md) · ADRs: [0001](../../adr/0001-gentle-cowork-as-domain-layer.md)