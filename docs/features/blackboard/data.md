---
title: Blackboard — data
owner: gentle-cowork-team
sources:
  - src/types.ts
  - src/blackboard.ts
verified: 6c2f540
status: current
---

# Blackboard — data

## Entity: TaskContract

```mermaid
erDiagram
    TaskContract {
        string id PK "gc-N, vc-N, ch-N"
        string objective "Delegated objective"
        string role "planner | implementer | verifier"
        string[] scope "File/path scope"
        string[] acceptanceCriteria "Success criteria"
        string specRef "odd/tasks/<feature>.md"
        string[] artifacts "JSON artifacts"
        string status "pending | in_progress | completed | failed"
        int version "Optimistic lock counter"
        ContractHistory[] history "Transition log"
        int leaseFence "Cryptographic nonce (optional)"
        int retryCount "CHANGES retries"
    }
    ContractHistory {
        string status "Status at transition"
        int version "Version at transition"
        string nodeId "Originating node"
        string timestamp "ISO timestamp"
        int leaseFence "Fence at transition"
    }
    DecisionGraph {
        DecisionNode[] nodes "Decision nodes"
        DecisionEdge[] edges "Decision edges"
    }
    DecisionNode {
        string id PK "dec-<n>"
        string title "Decision title"
        string description "Decision description"
        string state "proposed | accepted | rejected | superseded"
        string[] affectedContracts "TaskContract ids"
        string[] codeRefs "file:line or file:symbol"
        string timestamp "ISO timestamp"
        int version "Graph version"
    }
    DecisionEdge {
        string from FK "DecisionNode.id"
        string to FK "DecisionNode.id"
        string type "depends_on | supersedes | relates_to"
    }
    TechDebtGraph {
        TechDebtNode[] nodes "Tech debt nodes"
        TechDebtEdge[] edges "Tech debt edges"
    }
    TechDebtNode {
        string id PK "debt-<n>"
        string title "Debt title"
        string description "Debt description"
        string severity "low | medium | high | critical"
        string state "open | acknowledged | in_progress | resolved | wont_fix"
        string[] affectedContracts "TaskContract ids"
        string[] codeRefs "file:line or file:symbol"
        string timestamp "ISO timestamp"
        int version "Graph version"
    }
    TechDebtEdge {
        string from FK "TechDebtNode.id"
        string to FK "TechDebtNode.id"
        string type "depends_on | blocks | relates_to"
    }
```

## Data dictionary

| Field | Type | Meaning | Valid values | Units | Written by |
|---|---|---|---|---|---|
| `id` | string | Unique contract identifier | `gc-<n>`, `vc-<n>`, `ch-<n>` | — | Extension (counter) |
| `objective` | string | Human-readable task description | Non-empty | — | Delegation input / command |
| `role` | string | Current role in chain | `planner`, `implementer`, `verifier` | — | Chain orchestrator |
| `scope` | string[] | File/path globs for implementer | Repository-relative paths | — | Delegation input |
| `acceptanceCriteria` | string[] | Success criteria per step | Non-empty strings | — | Delegation input / planner |
| `specRef` | string | Path to ODD spec document | `odd/tasks/<feature>.md` | — | Delegation input / command |
| `artifacts` | string[] | JSON-serialized artifacts | Valid JSON strings | — | Role output (verdict, plan, result) |
| `status` | string | Contract lifecycle state | `pending`, `in_progress`, `completed`, `failed` | — | Extension / chain |
| `version` | int | Optimistic concurrency counter | ≥ 1, increments on update | — | Blackboard (`putContract`) |
| `history` | ContractHistory[] | Immutable transition log | Append-only | — | Blackboard (`putContract`) |
| `leaseFence` | int? | Cryptographic freshness token | Unix timestamp (ms) from `generateFence()` | ms | Blackboard / lease grant |
| `retryCount` | int | Number of CHANGES retries | 0..3 | — | Chain orchestrator |

## ContractHistory entry

| Field | Type | Meaning | Written by |
|---|---|---|---|
| `status` | string | Status at this transition | `putContract` |
| `version` | int | Contract version at transition | `putContract` |
| `nodeId` | string | Originating node (`extension`, `master`, worker `nodeId`) | `putContract` |
| `timestamp` | string | ISO 8601 timestamp | `putContract` |
| `leaseFence` | int? | Lease fence at transition | `putContract` |

## DecisionNode data dictionary

| Field | Type | Meaning | Valid values | Units | Written by |
|---|---|---|---|---|---|
| `id` | string | Unique decision identifier | `dec-<n>` | — | Blackboard (`addDecision`) |
| `title` | string | Decision title | Non-empty | — | Delegation input / command |
| `description` | string | Decision description | Non-empty | — | Delegation input / command |
| `state` | string | Decision lifecycle state | `proposed`, `accepted`, `rejected`, `superseded` | — | Blackboard (`addDecision`) |
| `affectedContracts` | string[] | Related TaskContract ids | Valid contract ids | — | `linkDecisionToContract` |
| `codeRefs` | string[] | Code references | `file:line` or `file:symbol` | — | `linkDecisionToCode` |
| `timestamp` | string | ISO 8601 timestamp | — | — | `addDecision` |
| `version` | int | Graph version counter | ≥ 1, increments on update | — | Blackboard (`addDecision`/`addDecisionEdge`) |

## DecisionEdge data dictionary

| Field | Type | Meaning | Valid values | Units | Written by |
|---|---|---|---|---|---|
| `from` | string | Source DecisionNode id | Valid DecisionNode id | — | `addDecisionEdge` |
| `to` | string | Target DecisionNode id | Valid DecisionNode id | — | `addDecisionEdge` |
| `type` | string | Edge type | `depends_on`, `supersedes`, `relates_to` | — | `addDecisionEdge` |

## TechDebtNode data dictionary

| Field | Type | Meaning | Valid values | Units | Written by |
|---|---|---|---|---|---|
| `id` | string | Unique tech debt identifier | `debt-<n>` | — | Blackboard (`addTechDebt`) |
| `title` | string | Debt title | Non-empty | — | Delegation input / command |
| `description` | string | Debt description | Non-empty | — | Delegation input / command |
| `severity` | string | Debt severity level | `low`, `medium`, `high`, `critical` | — | `addTechDebt` |
| `state` | string | Debt lifecycle state | `open`, `acknowledged`, `in_progress`, `resolved`, `wont_fix` | — | `addTechDebt` / `updateDebtStatus` |
| `affectedContracts` | string[] | Related TaskContract ids | Valid contract ids | — | `linkDebtToContract` |
| `codeRefs` | string[] | Code references | `file:line` or `file:symbol` | — | `linkDebtToCode` |
| `timestamp` | string | ISO 8601 timestamp | — | — | `addTechDebt` |
| `version` | int | Graph version counter | ≥ 1, increments on update | — | Blackboard (`addTechDebt`/`addTechDebtEdge`) |

## TechDebtEdge data dictionary

| Field | Type | Meaning | Valid values | Units | Written by |
|---|---|---|---|---|---|
| `from` | string | Source TechDebtNode id | Valid TechDebtNode id | — | `addTechDebtEdge` |
| `to` | string | Target TechDebtNode id | Valid TechDebtNode id | — | `addTechDebtEdge` |
| `type` | string | Edge type | `depends_on`, `blocks`, `relates_to` | — | `addTechDebtEdge` |

## Blackboard file structure

```json
{
  "contracts": {
    "gc-1": { "id": "gc-1", "objective": "...", "role": "planner", ..., "version": 3, "history": [...] },
    "vc-1": { "id": "vc-1", ..., "version": 1, "history": [...] }
  },
  "decisions": { "nodes": [...], "edges": [...] },
  "techDebt": { "nodes": [...], "edges": [...] }
}
```

- Top-level object with `contracts` map (key = contract id), `decisions`, and `techDebt`
- No separate version field for the board itself — each contract has its own version; graphs have their own version counters
- File is rewritten atomically on every `putContract`, `addDecision`, `addDecisionEdge`, `addTechDebt`, `addTechDebtEdge`

## Persistence guarantees

| Guarantee | Mechanism |
|---|---|
| **Atomicity** | Write to `.blackboard.json.tmp` → `rename()` (POSIX atomic) |
| **Durability** | `fsync` implied by `rename` on most filesystems |
| **Concurrency** | File lock (`.lock.<random>`) + version counter (optimistic) |
| **Crash recovery** | Lock file cleaned on next acquire; board reloads from JSON |
| **History integrity** | Append-only `history` array; never mutated after write |

## Open questions

- Should the blackboard file be git-tracked for audit/review?
- Is there a need for TTL-based contract expiration?
- Should `history` be capped to prevent unbounded growth?