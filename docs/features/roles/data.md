---
title: Roles — data
owner: gentle-cowork-team
sources:
  - agents/cowork-planner.md
  - agents/cowork-implementer.md
  - agents/cowork-verifier.md
  - src/roles.ts
  - src/verifier.ts
  - src/types.ts
verified: 6c2f540
status: current
---

# Roles — data

## Planner prompt input

| Field | Source | Description |
|---|---|---|
| `objective` | Delegation input / command | High-level goal |
| `specRef` | Delegation input / command | Path to `odd/tasks/<feature>.md` |
| `context` | Blackboard (previous contracts) | Optional prior art |

## Planner output (Plan)

```typescript
interface PlanStep {
  index: number;           // 0-based
  objective: string;       // What this step achieves
  scope: string[];         // File/path globs for implementer
  acceptanceCriteria: string[];  // How to verify this step
  role: "implementer";     // Always implementer for now
}
```

| Field | Type | Meaning | Valid values |
|---|---|---|---|
| `index` | int | Step order | 0, 1, 2... |
| `objective` | string | Step goal | Non-empty |
| `scope` | string[] | Files implementer may touch | Repo-relative globs |
| `acceptanceCriteria` | string[] | Success conditions | Non-empty strings |
| `role` | string | Executing role | `implementer` |

## Implementer prompt input

| Field | Source | Description |
|---|---|---|
| `step` | PlanStep | Current step to execute |
| `plan` | PlanStep[] | Full plan (context) |
| `specRef` | Contract | ODD spec path |
| `previousArtifacts` | string[] | Artifacts from prior steps |

## Implementer output (ArtifactSummary)

```typescript
interface ArtifactSummary {
  stepIndex: number;
  filesChanged: string[];
  summary: string;           // What was done
  testCommands?: string[];   // How to verify
  notes?: string;            // Caveats, follow-ups
}
```

## Verifier prompt input

| Field | Source | Description |
|---|---|---|
| `contractId` | Contract | Verification contract ID |
| `specRef` | Contract | ODD spec path |
| `requirements` | Spec (S#) | Array of `{id, description}` from spec |
| `artifacts` | Chain | All implementer artifacts |
| `lenses` | Fixed | `["review-readability", "review-reliability"]` |

## Verifier output (VerifyVerdict)

```typescript
interface VerifyVerdict {
  outcome: "APPROVE" | "CHANGES";
  requirements: {
    id: string;           // S1, S2, ...
    verdict: "pass" | "fail" | "untested";
    evidence: string;     // What was checked
  }[];
  report: string;         // Human-readable summary
}
```

## Native review result artifact (gentle-ai.review-result-artifact/v2)

```typescript
interface ReviewResultArtifact {
  schema: "gentle-ai.review-result-artifact/v2";
  capability: "review.native_result_artifact";
  sha256: string;
  lineageId: string;
  targetIdentity: string;  // sha256:...
  lens: "review-readability" | "review-reliability" | "review-risk" | "review-resilience";
  selectedOrder: number;
  subjectHash: string;
  admissionDecision: "completed";
  path?: string;
  reference?: string;
}
```

## TaskContract artifacts

Each role appends to `TaskContract.artifacts`:

| Role | Artifact content |
|---|---|
| Planner | `JSON.stringify({ plan: PlanStep[] })` |
| Implementer | `JSON.stringify(ArtifactSummary)` |
| Verifier | `JSON.stringify(VerifyVerdict)` |

## Subagent spawn config (SubagentSpawnOptions)

```typescript
interface SubagentSpawnOptions {
  cwd: string;                    // Working directory
  provider?: string;              // Model provider (from Pi ctx)
  model?: string;                 // Model ID (from Pi ctx)
  fallbackModels?: string[];      // From profile-fallbacks.json
}
```

## Role permissions (flat tree guard)

| Role | Can intercept delegation? | Can spawn subagents? |
|---|---|---|
| Planner | No (`GENTLE_COWORK_ROLE=1`) | No |
| Implementer | No (`GENTLE_COWORK_ROLE=1`) | No |
| Verifier | No (`GENTLE_COWORK_ROLE=1`) | No |

**Code:** `src/gentle-cowork.ts` — `if (process.env.GENTLE_COWORK_ROLE === "1") return;`

## Open questions

- Should the planner ever output `verifier` steps directly (skip implementer)?
- Is there a need for structured `testCommands` in ArtifactSummary for automated verification?
- Should verifier output include line references to code for failed S#?