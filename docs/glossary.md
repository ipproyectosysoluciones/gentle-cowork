---
title: Glossary
owner: gentle-cowork-team
sources:
  - src/types.ts
  - src/blackboard.ts
  - src/gentle-cowork.ts
  - src/verifier.ts
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/subagent.ts
  - src/zero-trust/
verified: 6c2f540
status: current
---

# Glossary

| Term | Meaning | Not to be confused with | In code |
|---|---|---|---|
| **TaskContract** | Lightweight orchestration data carrying id, objective, role, scope, acceptanceCriteria, specRef, artifacts, status, version, history, leaseFence, retryCount | Formal spec/design document (SDD artifact) | `src/types.ts:TaskContract` |
| **specRef** | Path to the ODD feature document under `odd/tasks/<feature>.md` that drives the delegation | A paraphrased summary or inline requirement list | `TaskContract.specRef` |
| **cowork-planner** | Read-only role that decomposes an objective into a plan with scope and acceptance criteria | Native Pi delegation or generic planner | `agents/cowork-planner.md` |
| **cowork-implementer** | Scoped-write role that executes one plan step and produces an artifact summary | Generic implementer or native writer | `agents/cowork-implementer.md` |
| **cowork-verifier** | Read + tests role that validates per ODD spec requirement (S#) via native gentle-shell review | Generic test runner or linter | `agents/cowork-verifier.md` |
| **Blackboard** | Shared orchestration state file (`.gentle-cowork/blackboard.json`) with atomic JSON, file locking, lease/fence, version counter | In-memory state or simple JSON file without locking | `src/blackboard.ts:Blackboard` |
| **Lease fence** | Cryptographic token (`generateFence`) that proves freshness and prevents replay of stale contract updates | Simple version counter or timestamp | `src/blackboard.ts:generateFence` |
| **Version counter** | Optimistic concurrency control integer incremented on every contract update | Lease fence (cryptographic) | `TaskContract.version` |
| **Native review integration** | Verification via gentle-shell's `review.start`/`review.finalize` with lenses `review-readability` + `review-reliability` | Custom verifier subagent (`runVerifier`) | `src/verifier.ts:runNativeVerify` |
| **ODD (Organic Driven Development)** | The mandatory workflow: authorize → explore → resolve uncertainty → classify → track → implement → close | SDD (Spec-Driven Development) | `AGENTS.md`, `odd/tasks/*.md` |
| **Named delegation reason** | One of: real parallelism, independent verification, context backstop — never "task looks big" | Task size, complexity, or file count | `gentle-cowork.ts:tool_call hook` |
| **CHANGES verdict** | Verifier found issues; triggers implementer retry (max 3) | APPROVE (all S# pass) | `src/verifier.ts:VerifyVerdict` |
| **Dogfood** | Running the orchestrator's own multi-node validation via Pi `bash_background` jobs | Production multi-node deployment | `scripts/dogfood-native.ts` |
| **Zero-trust layer** | mTLS (C1), message size limits (C3), JSON depth (C5), wss:// (C6), rate limiting (C7), inbound text limits (C9), admin headers (L1), audit log (L2), ping/pong (L3), admin rate limit (M1), admin text limits (M3) | Traditional perimeter security | `src/zero-trust/` |
| **Flat delegation tree** | Subagents never spawn sub-subagents; chain is always planner → implementer → verifier | Recursive/nested delegation | `gentle-cowork.ts:GENTLE_COWORK_ROLE guard` |
| **Herdr state** | Per-session state file (`~/.herdr/sessions/<session-id>.json`) for master/worker lifecycle export | Blackboard state (shared orchestration) | `src/herdr-state.ts`, `src/herdr-integration.ts` |
| **Profile fallbacks** | Model fallback chain via `profile-fallbacks.json` (e.g., Nemotron-3-Ultra → Nemotron-3-Super) | Single model with retries | `profile-fallbacks.json` |
| **Command guards** | Native Pi guard policies (once/session/always/deny) for `/cowork-*` commands | Application-level authorization | `.pi/gentle-ai/runtime-guardrails.json` |
| **TUI Riel** | Native sidebar/rail integration point for the blackboard dashboard skill | Standalone dashboard UI | `design/blackboard-dashboard/`, `src/dashboard.ts` |
| **DecisionGraph** | Architectural decision graph with nodes (decisions) and edges (dependencies/supersedes/relates_to); persists in blackboard | Tech debt graph or contract history | `src/architectural-memory.ts:DecisionGraph` |
| **DecisionNode** | Single architectural decision with title, description, state (proposed/accepted/rejected/superseded), affected contracts, code refs | TechDebtNode or TaskContract | `src/architectural-memory.ts:DecisionNode` |
| **DecisionEdge** | Dependency relationship between decisions (depends_on, supersedes, relates_to); cycles forbidden | TechDebtEdge | `src/architectural-memory.ts:DecisionEdge` |
| **TechDebtGraph** | Technical debt registry with nodes (debt items) and edges (depends_on/blocks/relates_to); persists in blackboard | Decision graph or contract history | `src/tech-debt.ts:TechDebtGraph` |
| **TechDebtNode** | Single technical debt item with title, description, severity (low/medium/high/critical), state (open/acknowledged/in_progress/resolved/wont_fix), affected contracts, code refs | DecisionNode or TaskContract | `src/tech-debt.ts:TechDebtNode` |
| **TechDebtEdge** | Dependency relationship between debt items (depends_on, blocks, relates_to); cycles forbidden | DecisionEdge | `src/tech-debt.ts:TechDebtEdge` |
| **DebtSeverity** | Classification of tech debt impact: low, medium, high, critical | Task priority or contract retry count | `src/tech-debt.ts:DebtSeverity` |
| **DebtState** | Lifecycle state of tech debt: open, acknowledged, in_progress, resolved, wont_fix | TaskContract.status | `src/tech-debt.ts:DebtState` |