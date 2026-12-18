---
title: Verifier — data
owner: gentle-cowork-team
sources:
  - src/verifier.ts
  - src/types.ts
  - docs/verify-alignment.md
verified: e04b202
status: current
---

# Verifier — data

## ODD Spec requirements (S1, S2)

From `odd/tasks/gentle-cowork-extension.md`:

| Spec | Description | Verification target |
|---|---|---|
| **S1** | `TaskContract` exports `specRef: string` | `src/types.ts:TaskContract` |
| **S2** | `CoworkRole` exports exactly 'planner', 'implementer', 'verifier' | `src/types.ts:CoworkRole` |

## Native lens mapping

| ODD Spec | Primary lens | Secondary lens | Rationale |
|---|---|---|---|
| **S1** | `review-readability` | `review-reliability` | Type export verification ensures code readability and type reliability |
| **S2** | `review-reliability` | `review-readability` | Enum completeness and type safety ensure reliability and readability |

## Verification input

| Field | Source | Description |
|---|---|---|
| `contractId` | Chain/Command | Verification contract ID (`vc-N`, `ch-N`) |
| `specRef` | Contract | Path to ODD spec (`odd/tasks/gentle-cowork-extension.md`) |
| `cwd` | Pi session | Working directory for file reads |

## Type verification checks (runPhase1TypeVerification)

### S1: TaskContract.specRef

```typescript
// Checks:
1. TaskContract interface exists
2. TaskContract has property 'specRef'
3. specRef type is 'string' (not optional, not any)
4. specRef is documented (JSDoc/comment)
```

### S2: CoworkRole enum

```typescript
// Checks:
1. CoworkRole type exists (enum or union)
2. CoworkRole has exactly 3 members: 'planner', 'implementer', 'verifier'
3. No extra members
4. No missing members
5. Used in TaskContract.role (exhaustive)
```

## Native review request

```typescript
interface NativeStartRequest {
  cwd: string;
  lenses: ["review-readability", "review-reliability"];
  lensesReason: "Verifying ODD spec S1/S2 against src/types.ts. S1 (TaskContract.specRef: string) maps to review-readability; S2 (CoworkRole enum) maps to review-reliability.";
  projection: "workspace";
  agent: "pi";
}
```

## Native review result artifact

```typescript
interface ReviewResultArtifact {
  schema: "gentle-ai.review-result-artifact/v2";
  capability: "review.native_result_artifact";
  sha256: string;           // Hash of verification result
  lineageId: string;        // From review.start
  targetIdentity: string;   // sha256:... (subject hash)
  lens: "review-readability" | "review-reliability";
  selectedOrder: number;    // 0 or 1
  subjectHash: string;      // Hash of reviewed content
  admissionDecision: "completed";
}
```

## Verifier output (VerifyVerdict)

```typescript
interface VerifyVerdict {
  outcome: "APPROVE" | "CHANGES";
  requirements: {
    id: string;           // "S1", "S2"
    verdict: "pass" | "fail" | "untested";
    evidence: string;     // What was checked, file:line
  }[];
  report: string;         // Human-readable summary
}
```

## Example verdict

```json
{
  "outcome": "APPROVE",
  "requirements": [
    {"id": "S1", "verdict": "pass", "evidence": "src/types.ts:15 TaskContract.specRef: string"},
    {"id": "S2", "verdict": "pass", "evidence": "src/types.ts:22 CoworkRole = 'planner' | 'implementer' | 'verifier'"}
  ],
  "report": "Both S1 and S2 verified. TaskContract exports specRef:string. CoworkRole has exactly 3 values."
}
```

## Legacy VerifyVerdict (runVerifier - deprecated)

Same structure but populated by custom subagent parsing instead of native review.

## Open questions

- Should verification cover more specs (S3+) as the project grows?
- Is there a need for incremental verification (only changed specs)?
- Should the verifier check runtime behavior (not just types)?