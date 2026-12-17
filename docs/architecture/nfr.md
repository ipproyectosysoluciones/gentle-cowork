---
title: Non-functional requirements
owner: gentle-cowork-team
sources:
  - src/blackboard.ts
  - src/verifier.ts
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/subagent.ts
  - src/zero-trust/
  - package.json
  - ROADMAP.md
verified: 6c2f540
status: current
---

# Non-functional requirements

Every target needs a source (a decision, a contract, a person). Unknown values stay `TBD (owner)` — never invent them.

| Area | Target | Measured by | Source | Current |
|---|---|---|---|---|
| **TypeScript strictness** | Zero `any`, zero errors | `npx tsc --noEmit` | AGENTS.md, package.json | ✅ Clean |
| **Test coverage** | Full suite passes | `npx vitest run` (307 tests) | AGENTS.md, ROADMAP.md | ✅ 307 passed, 3 todo |
| **Extension load time** | < 500ms | Manual / Pi startup | — | TBD |
| **Command response time** | < 2s for `/cowork*` | Manual | — | TBD |
| **Subagent spawn latency** | < 10s (pi --mode rpc) | `src/subagent.ts:READINESS_ATTEMPTS × READINESS_DELAY_MS` | `src/subagent.ts` | 30s max (15 × 2s) |
| **Chain timeout** | 900s (15 min) per role turn | `src/gentle-cowork.ts:CHAIN_TIMEOUT_MS` | ROADMAP Phase 2 | 900s |
| **Verifier timeout** | 300s (5 min) per verification | `src/gentle-cowork.ts:VERIFY_TIMEOUT_MS` | ROADMAP Phase 1 | 300s |
| **Max chain retries** | 3 (after CHANGES verdict) | `src/gentle-cowork.ts:MAX_CHAIN_RETRIES` | ROADMAP Phase 2 | 3 |
| **Blackboard write latency** | < 50ms (atomic JSON + lock) | `src/blackboard.ts:putContract` | Phase 4 | TBD |
| **Blackboard read latency** | < 10ms | `src/blackboard.ts:getContract` | Phase 4 | TBD |
| **Decision graph write latency** | < 50ms (atomic JSON + lock) | `src/blackboard.ts:addDecision` | Phase 7.1 | TBD |
| **Tech debt write latency** | < 50ms (atomic JSON + lock) | `src/blackboard.ts:addTechDebt` | Phase 7.2 | TBD |
| **WS message latency (local)** | < 10ms (127.0.0.1) | `src/ws/` | Phase 5 local | TBD |
| **WS message latency (remote)** | < 100ms (typical VPS) | `src/ws/` + network | Phase 5 remote | TBD |
| **Max concurrent workers** | Unbounded (allowlist-limited) | `src/zero-trust/allowlist.ts` | Phase 5 | TBD |
| **mTLS handshake time** | < 500ms | `src/zero-trust/crypto.ts`, `src/ws/` | T5.7 (C1, C6) | TBD |
| **Admin API rate limit** | 60 req/min per IP (token bucket) | `src/zero-trust/admin-api.ts` | T5.7 (M1) | 60/min |
| **Message size limit** | 1 MB (C3) | `src/zero-trust/transport.ts` | T5.7 (C3) | 1 MB |
| **JSON depth limit** | 32 levels (C5) | `src/zero-trust/transport.ts` | T5.7 (C5) | 32 |
| **Inbound text length limit** | 10 KB (C9, M3) | `src/zero-trust/transport.ts` | T5.7 (C9, M3) | 10 KB |
| **Dogfood timeout** | 300s default, max 1800s | `scripts/dogfood-native.ts` | Phase 5 | 300s |
| **Herdr state write** | On session events | `src/herdr-integration.ts` | PI-T3 | Opt-in |
| **Profile fallback switch** | Automatic on failure | `profile-fallbacks.json` | PI-T4 | Configured |
| **Command guard enforcement** | Per policy (confirm) | `.pi/gentle-ai/runtime-guardrails.json` | PI-T2 | Active |

## Scale limits

| Dimension | Limit | Notes |
|---|---|---|
| Concurrent Pi sessions (local) | OS file descriptor limit | Blackboard uses file locking |
| Contract history per blackboard | Unbounded (JSON array) | Consider rotation for long-running |
| Subagent spawns per session | Node.js process limit | `pi --mode rpc` per subagent |
| WS connections per master | OS limit + rate limiting | Admin API: 60 req/min/IP |

## Data retention

| Data | Retention | Source |
|---|---|---|
| Blackboard contracts | Until manual cleanup | `.gentle-cowork/blackboard.json` |
| Decision graph | Until manual cleanup | `.gentle-cowork/blackboard.json` |
| Tech debt registry | Until manual cleanup | `.gentle-cowork/blackboard.json` |
| Herdr session state | Until manual cleanup | `~/.herdr/sessions/` |
| Launcher logs (stderr) | Session lifetime | Console output |
| Dogfood shared dir | Until manual cleanup | `/tmp/...` or `--shared-dir` |

## Open questions

- Should there be a max contract history size with automatic rotation?
- What are the target SLOs for multi-node remote (latency, availability)?
- Is there a need for blackboard backup/snapshot mechanism?