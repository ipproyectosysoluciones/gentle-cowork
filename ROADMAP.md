# gentle-cowork — ROADMAP

> Phased implementation plan. Each phase is independently testable and ODD-compliant.

```mermaid
flowchart LR
    P0[Phase 0<br>Skeleton] --> P1[Phase 1<br>Single-role verify]
    P1 --> P2[Phase 2<br>Full chain<br>Plan→Impl→Verify]
    P2 --> P3[Phase 3<br>ODD invisible<br>delegation]
    P3 --> P4[Phase 4<br>Blackboard state]
    P4 --> P5[Phase 5<br>Multi-node<br>scaling]
    P5 --> P6[Phase 6<br>Business Layer]
    P6 --> P7[Phase 7<br>Memory + Validation]
    P7 --> P8[Phase 8<br>Smart Profiles]
```

## Phase 0 — Skeleton (current)

- [x] Project structure (README, ROADMAP, src/, agents/, skills/)
- [x] TaskContract type definition (src/types.ts)
- [x] Extension entry point with `/cowork` command (src/gentle-cowork.ts)
- [x] Agent definitions: planner, implementer, verifier (agents/)
- [x] SKILL.md for the gentle-ai skill system

**Exit criteria:** `pi -e ./src/gentle-cowork.ts` loads without errors; `/cowork` prints status; TaskContract type compiles.

## Phase 1 — Single-role verification

- [x] Spawn a `cowork-verifier` subagent (`pi --mode rpc`) with a test prompt
- [x] Receive the verifier's verdict (APPROVE/CHANGES)
- [x] Log the verdict to the launcher log

**Exit criteria:** A verifier subagent runs, reads a test file, and returns a structured verdict.

## Phase 2 — Planner → Implementer → Verifier chain (with native gentle-shell review integration)

- [x] `cowork-planner` receives an objective, returns a plan (list of steps with scope + criteria)
- [x] `cowork-implementer` receives one step, executes it, returns an artifact summary
- [x] `cowork-verifier` receives the artifact, runs tests, returns a per-S# verdict
- [x] If verdict is `CHANGES`, loop back to implementer (max 3 retries)
- [x] **Native review integration**: `runNativeVerify` uses `gentle-shell` native `review.start`/`review.finalize` with lenses `review-readability` + `review-reliability` for ODD S1/S2 verification (see [docs/verify-alignment.md](docs/verify-alignment.md))

**Exit criteria:** A complete plan → implement → verify cycle runs without manual intervention; native review integration verified (307 tests pass, typecheck clean).

## Phase 3 — ODD integration (invisible delegation)

- [x] Hook into `tool_call` — detect when gentle-shell is about to delegate (tool names containing "delegate" or "subagent")
- [x] When detected and a named reason exists → apply role orchestration instead of native delegation
- [x] When no reason exists → let native delegation proceed (do NOT intercept)
- [x] The user should never need to invoke `/cowork` explicitly

**Exit criteria:** Delegation happens naturally; the user describes what they need and the orchestration is invisible.

## Phase 4 — Blackboard state (shared orchestration state)

- [x] A shared state file (JSON) that all roles read/write
- [x] TaskContract persistence (pending → in_progress → completed/failed)
- [x] Survives daemon restart (state file on disk)

**Exit criteria:** A delegation can be interrupted and resumed without losing the contract state.

## Phase 5 — Multi-node scaling ✅ COMPLETED

- [x] Master/Worker architecture: gentle-shell on a VPS as orchestrator, gentle-cowork agents on distributed workers
- [x] WebSocket communication layer with mTLS
- [x] Zero-Trust security (TLS, per-role permissions, allowlisted workers, message limits, JSON depth limits)
- [x] Horizontal scaling: add workers by deploying new gentle-shell instances
- [x] Dogfood local validation (T5.8)
- [x] Remote worker Docker launcher (T5.9)
- [x] Native reviews: T5.7 risk + reliability lenses approved; T5.9 resilience lens **PAUSED** (provider output budget exceeded)
- [x] Smoke real VPS: **PENDING OPERATOR** (requires maintainer host+key)

**Exit criteria:** Two nodes communicating; a task delegated to a remote worker completes and returns a verdict. ✅ Local dogfood validated.

## Phase 6 — Business Layer (Contract Schema, Interpreter, Metering, Guards, Reports, Dogfood) ✅ COMPLETED

- [x] 6.1 Contract Schema (native review ✅)
- [x] 6.2 Interpreter (merged into phase6.md)
- [x] 6.3 Metering (merged into phase6.md)
- [x] 6.4 Budget Guards (native review ✅)
- [x] 6.5 Reports
- [x] 6.6 Dogfood (Phase 6 T8)

**Exit criteria:** 6 slices, native reviews 6.1/6.2/6.4 approved, dogfood T8 passing.

## Phase 7 — Architectural Memory + Validation Suites ✅ COMPLETED

- [x] 7.1 Decision Graph (architectural decisions with DAG, cycle detection, code refs)
- [x] 7.2 Tech Debt Registry (severity, state, affected contracts, DAG with cycle detection)
- [x] 7.3 Context Injection (architectural context for subagents)
- [x] 7.4 Validation Suites (type verification + budget + guards)
- [x] 7.5 Compliance Clause (ODD compliance verification)

**Exit criteria:** Decision graph and tech debt registry persisted in blackboard, validation suites integrated.

## Phase 8 — Smart Profiles (Skill Taxonomy, Worker Matching, Dogfood) ✅ COMPLETED

- [x] 8.1 Skill Taxonomy (248 skills, native review ✅)
- [x] 8.2 WorkerMatcher (auto-match + capacity + cost estimation, native review ✅ readability + reliability)
- [x] 8.3 Dogfood heterogeneous (Phase 8 T8)
- [x] 8.4 Contractual Closeout

**Exit criteria:** 248 skills cataloged, WorkerMatcher with budget guard integration, heterogeneous dogfood passing.

---

## Current Status Summary

| Phase | Status | Slices | Tests | Native Reviews |
|-------|--------|--------|-------|----------------|
| 0-4 | ✅ Complete | Base | — | — |
| 5 | ✅ Complete | T5.1-T5.9 | 200+ | 2/3 lenses (resilience PAUSED) |
| 6 | ✅ Complete | 6.1-6.6 | — | 6.1, 6.2, 6.4 approved |
| 7 | ✅ Complete | 7.1-7.5 | — | — |
| 8 | ✅ Complete | 8.1-8.3 + closeout | — | 8.1, 8.2 approved |

**Total:** 505 tests passing / 3 todo | Typecheck: Clean

---

## Non-goals

- No sprints, no SDD artifacts, no formal proposal/spec/design documents
- No auto-activation by file count (delegation by reason only)
- No sub-subagent spawning (flat tree)
- No replacement of the gentle-ai review authority (verifier invokes it, never replaces it)
