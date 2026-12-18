---
title: Roles — planner, implementer, verifier
owner: gentle-cowork-team
sources:
  - agents/cowork-planner.md
  - agents/cowork-implementer.md
  - agents/cowork-verifier.md
  - src/roles.ts
  - src/verifier.ts
  - src/subagent.ts
  - src/gentle-cowork.ts
verified: 6c2f540
status: current
---

# Roles

The three specialized subagent roles that execute the orchestration chain. Each role is a **Pi subagent** (`pi --mode rpc`) with a specific prompt and permission level. The intelligence stays in the model; gentle-cowork only routes and records.

## Purpose

- **cowork-planner** (read-only): Decomposes an objective into a plan with scoped steps and acceptance criteria
- **cowork-implementer** (scoped write): Executes one plan step, produces an artifact summary
- **cowork-verifier** (read + tests): Validates per ODD spec requirement (S#) via native gentle-shell review

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph chain["Orchestration Chain"]
        planner["cowork-planner\n(pi --mode rpc)\nread-only"]
        implementer["cowork-implementer\n(pi --mode rpc)\nscoped write"]
        verifier["cowork-verifier\n(pi --mode rpc)\nread + tests"]
    end
    
    subgraph prompts["Prompt Templates"]
        planner_prompt["planner prompt\nobjective + specRef"]
        impl_prompt["implementer prompt\nstep + context"]
        verify_prompt["verifier prompt\nartifacts + S# list"]
    end
    
    subgraph native["Native Integration"]
        native_review["gentle-shell native review\nreview.start/finalize\nlenses: readability + reliability"]
    end
    
    planner_prompt --> planner
    impl_prompt --> implementer
    verify_prompt --> verifier
    verifier --> native_review
    planner -->|"plan (steps[])"| implementer
    implementer -->|"artifact"| verifier
    verifier -.->|"APPROVE/CHANGES"| implementer
```

| Component | Responsibility | Code |
|---|---|---|
| `cowork-planner` agent | Read-only decomposition prompt | `agents/cowork-planner.md` |
| `cowork-implementer` agent | Scoped write execution prompt | `agents/cowork-implementer.md` |
| `cowork-verifier` agent | Verification prompt with native review | `agents/cowork-verifier.md` |
| `runChain` | Orchestrates planner → implementer → verifier | `src/roles.ts:runChain` |
| `runVerifier` | Legacy custom verifier (deprecated) | `src/verifier.ts:runVerifier` |
| `runNativeVerify` | Native review integration | `src/verifier.ts:runNativeVerify` |
| `createRpcSubagent` | Spawns `pi --mode rpc` with model config | `src/subagent.ts:createRpcSubagent` |

## Depends on / used by

- **Uses:** `src/subagent.ts` (spawn), `src/verifier.ts` (verification), `src/gentle-cowork.ts` (chain orchestration), `agents/*.md` (prompts)
- **Used by:** `/cowork-chain`, `/cowork-verify`, delegation interception (`tool_call` hook)

## See also

[Data](data.md) · [States](states.md) · [Flows](flows.md) · [Verifier](../verifier/README.md) · ADRs: [0001](../../adr/0001-gentle-cowork-as-domain-layer.md)