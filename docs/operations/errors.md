---
title: Error catalog
owner: gentle-cowork-team
sources:
  - src/gentle-cowork.ts
  - src/blackboard.ts
  - src/subagent.ts
  - src/verifier.ts
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - src/orchestrator/remote-bridge.ts
  - src/zero-trust/
  - src/ws/
verified: 6c2f540
status: current
---

# Error catalog

All errors that can surface to the developer or appear in launcher logs (stderr).

## Extension command errors

| Code | Cause | What the user sees | Retryable | Raised in |
|---|---|---|---|---|
| `NO_CONTRACTS` | `/cowork-contract` called before any contract | "No contracts issued yet." | N/A | `src/gentle-cowork.ts:CONTRACT_COMMAND` |
| `VERIFIER_SPAWN_FAILED` | `pi --mode rpc` failed to start | "Verification failed: <error>" | Yes (transient) | `src/gentle-cowork.ts:VERIFY_COMMAND` |
| `VERIFIER_TIMEOUT` | Verifier exceeded `VERIFY_TIMEOUT_MS` (5 min) | "Verification failed: timeout" | Yes | `src/verifier.ts`, `src/subagent.ts` |
| `CHAIN_SPAWN_FAILED` | Subagent spawn failed in chain | "Chain failed: <error>" | Yes (transient) | `src/gentle-cowork.ts:CHAIN_COMMAND` |
| `CHAIN_TIMEOUT` | Role turn exceeded `CHAIN_TIMEOUT_MS` (15 min) | "Chain failed: timeout" | Yes | `src/roles.ts:runChain` |
| `CHAIN_MAX_RETRIES` | 3 CHANGES verdicts reached | "Chain failed: max retries exceeded" | No (fix required) | `src/roles.ts:runChain` |
| `DOGFOOD_INVALID_SUBCOMMAND` | Unknown `/cowork-dogfood` subcommand | "Dogfood native usage: /cowork-dogfood <run\|master\|worker>" | N/A | `src/gentle-cowork.ts:DOGFOOD_COMMAND` |

## Blackboard errors

| Code | Cause | What the user sees | Retryable | Raised in |
|---|---|---|---|---|
| `BLACKBOARD_LOCK_FAILED` | Could not acquire `.lock` file | "blackboard persist failed: lock timeout" | Yes (transient) | `src/blackboard.ts:Blackboard.putContract` |
| `BLACKBOARD_WRITE_FAILED` | Atomic write (temp + rename) failed | "blackboard persist failed: EACCES/ENOSPC" | Yes (transient) | `src/blackboard.ts:Blackboard.putContract` |
| `BLACKBOARD_READ_FAILED` | JSON parse error on load | "Could not load blackboard: <parse error>" | No (corrupt file) | `src/blackboard.ts:openBlackboard` |
| `BLACKBOARD_VERSION_CONFLICT` | Optimistic lock: version mismatch | "Version conflict: expected X, got Y" | Yes (retry with fresh read) | `src/blackboard.ts:Blackboard.putContract` |
| `BLACKBOARD_LEASE_EXPIRED` | Lease fence timestamp too old | "Lease expired for contract" | Yes (re-acquire) | `src/blackboard.ts:Blackboard.putContract` |
| `DECISION_NODE_EXISTS` | Decision node with same ID already exists | "DecisionNode with id X already exists" | No (code fix) | `src/blackboard.ts:addDecision` |
| `DECISION_EDGE_INVALID` | Decision edge references non-existent nodes | "Invalid DecisionEdge or references non-existent nodes" | No (code fix) | `src/blackboard.ts:addDecisionEdge` |
| `DECISION_CYCLE_DETECTED` | Adding edge would create a cycle | "Adding this edge would create a cycle: X -> Y" | No (code fix) | `src/blackboard.ts:addDecisionEdge` |
| `DECISION_NOT_FOUND` | Decision node not found by ID | "Decision not found: X" | No (config fix) | `src/blackboard.ts:linkDecisionToContract` |
| `DECISION_CODE_REF_INVALID` | Code reference format invalid or file not found | "Invalid code reference format (expected file:line or file:symbol): X" / "Code reference not traceable (file does not exist): X" | No (config fix) | `src/blackboard.ts:linkDecisionToCode` |
| `TECH_DEBT_NODE_EXISTS` | Tech debt node with same ID already exists | "TechDebtNode with id X already exists" | No (code fix) | `src/blackboard.ts:addTechDebt` |
| `TECH_DEBT_EDGE_INVALID` | Tech debt edge references non-existent nodes | "Invalid TechDebtEdge or references non-existent nodes" | No (code fix) | `src/blackboard.ts:addTechDebtEdge` |
| `TECH_DEBT_CYCLE_DETECTED` | Adding edge would create a cycle | "Adding this edge would create a cycle: X -> Y" | No (code fix) | `src/blackboard.ts:addTechDebtEdge` |
| `TECH_DEBT_NOT_FOUND` | Tech debt node not found by ID | "TechDebt not found: X" | No (config fix) | `src/blackboard.ts:linkDebtToContract` |
| `TECH_DEBT_CODE_REF_INVALID` | Code reference format invalid or file not found | "Invalid code reference format (expected file:line or file:symbol): X" / "Code reference not traceable (file does not exist): X" | No (config fix) | `src/blackboard.ts:linkDebtToCode` |
| `TECH_DEBT_CONTRACT_NOT_FOUND` | Referenced contract does not exist | "Referenced contract does not exist: X" | No (config fix) | `src/blackboard.ts:linkDebtToContract` |

## Subagent errors

| Code | Cause | What the user sees | Retryable | Raised in |
|---|---|---|---|---|
| `SUBAGENT_SPAWN_FAILED` | `pi --mode rpc` process failed to start | "Subagent spawn failed: <error>" | Yes (transient) | `src/subagent.ts:createRpcSubagent` |
| `SUBAGENT_READINESS_TIMEOUT` | No readiness signal after `READINESS_ATTEMPTS × READINESS_DELAY_MS` (30s) | "Subagent readiness timeout" | Yes | `src/subagent.ts:SubagentRpc.waitReady` |
| `SUBAGENT_RPC_ERROR` | RPC communication error | "RPC error: <message>" | Yes (transient) | `src/subagent.ts:SubagentRpc` |
| `SUBAGENT_PROCESS_EXIT` | Subagent process exited unexpectedly | "Subagent exited with code <code>" | Yes (transient) | `src/subagent.ts:SubagentRpc` |
| `FLAT_TREE_GUARD` | Role child attempted to intercept delegation | (Silent — returns early, no user message) | N/A | `src/gentle-cowork.ts:GENTLE_COWORK_ROLE` |

## Verifier errors

| Code | Cause | What the user sees | Retryable | Raised in |
|---|---|---|---|---|
| `VERIFIER_PROTOCOL_ERROR` | Native review consent declined or protocol error | "Native review consent declined" / "Protocol error" | No (consent) / Yes (protocol) | `src/verifier.ts:runNativeVerify` |
| `VERDICT_PARSE_FAILED` | Could not parse verifier output as `VerifyVerdict` | "Failed to parse verifier verdict" | No (code fix) | `src/verifier.ts:runVerifier` |
| `NATIVE_REVIEW_UNAVAILABLE` | `gentle-pi` native review CLI not available | "Native review unavailable" | No (version mismatch) | `src/verifier.ts:runNativeVerify` |
| `SPEC_REF_NOT_FOUND` | ODD spec file not found at `specRef` | "Spec not found: odd/tasks/..." | No (config fix) | `src/verifier.ts:runPhase1TypeVerification` |
| `TYPE_VERIFICATION_FAILED` | S1/S2 type checks failed | "S1: TaskContract.specRef missing" / "S2: CoworkRole enum mismatch" | No (code fix) | `src/verifier.ts:runPhase1TypeVerification` |

## Multi-node / WS errors

| Code | Cause | What the user sees | Retryable | Raised in |
|---|---|---|---|---|
| `WS_CONNECTION_REFUSED` | WS server not running / wrong port | "WebSocket connection refused" | Yes (start server) | `src/ws/client.ts` |
| `WS_TLS_HANDSHAKE_FAILED` | mTLS cert verification failed | "TLS handshake failed: cert not trusted" | No (cert fix) | `src/zero-trust/mtls.ts`, `src/ws/` |
| `WS_REGISTRATION_TIMEOUT` | No `register` message within 1s | "Registration timeout - no registration message received" | Yes (network) | `src/zero-trust/server.ts` |
| `WS_NOT_ALLOWLISTED` | Worker nodeId not in allowlist | "Worker <nodeId> not in allowlist" | No (config fix) | `src/zero-trust/server.ts:handleRegistration` |
| `WS_SERVER_AT_CAPACITY` | `MAX_CONNECTIONS` (1000) reached | "Server at capacity" | Yes (scale) | `src/zero-trust/server.ts` |
| `WS_ROLE_SEND_DENIED` | Role not authorized to send message type | "Role 'X' is not authorized to send message type 'Y'" | No (role fix) | `src/zero-trust/role-permissions.ts` |
| `WS_ROLE_RECEIVE_DENIED` | Role not authorized to receive message type | "Role 'X' is not authorized to receive message type 'Y'" | No (role fix) | `src/zero-trust/role-permissions.ts` |
| `WS_ATTESTATION_INVALID` | HMAC attestation verification failed | "Invalid attestation" | No (secret/timestamp) | `src/zero-trust/role-permissions.ts` |

## Admin API errors

| Code | HTTP | Cause | What the user sees | Retryable | Raised in |
|---|---|---|---|---|---|
| `ADMIN_RATE_LIMITED` | 429 | >60 req/min from same IP | "rate limited" | Yes (backoff) | `src/zero-trust/server.ts:AdminRateLimiter` |
| `ADMIN_NOT_FOUND` | 404 | Unknown admin endpoint | "not_found" | N/A | `src/zero-trust/server.ts` |
| `ADMIN_BAD_REQUEST` | 400 | Malformed request body | "bad_request" | No (fix request) | `src/zero-trust/server.ts` |

## Remote worker provisioning errors

| Code | Cause | What the user sees | Retryable | Raised in |
|---|---|---|---|---|
| `SSH_CONNECTION_FAILED` | Cannot SSH to VPS | "SSH connection failed: <error>" | Yes (network) | `scripts/launch-remote-worker.ts` |
| `DOCKER_NOT_INSTALLED` | VPS missing Docker | "Docker not installed on VPS" | No (provision) | `scripts/launch-remote-worker.ts` |
| `WORKER_CONTAINER_START_FAILED` | `docker run` failed | "Worker container failed to start" | Yes (transient) | `scripts/launch-remote-worker.ts` |
| `SSH_TUNNEL_FAILED` | Reverse tunnel couldn't open | "SSH tunnel failed: <error>" | Yes (network) | `scripts/launch-remote-worker.ts` |
| `WORKER_REGISTRATION_FAILED` | Worker didn't register on blackboard | "Worker registration verification failed" | Yes (retry) | `scripts/launch-remote-worker.ts` |
| `WORKER_ENV_WRITE_FAILED` | Cannot write `/etc/gentle-cowork/worker.env` | "Permission denied writing worker.env" | No (SSH user perms) | `scripts/launch-remote-worker.ts` |

## Common launcher log messages (not errors)

These appear in stderr and are **informational**, not failures:

| Message | Context |
|---|---|
| `[gentle-cowork] blackboard restored N contract(s) from ...` | `session_start` reload |
| `[gentle-cowork] cowork-verifier verdict for vc-N: APPROVE` | Verification completed |
| `[gentle-cowork] chain progress: <line>` | Chain step progress |
| `[gentle-cowork] chain result for ch-N: completed` | Chain finished |
| `[gentle-cowork] delegated chain crashed for gc-N: <error>` | Unhandled rejection guard |

## Retry guidance

| Error category | Retry strategy |
|---|---|
| **Transient** (network, timeout, lock contention) | Exponential backoff, max 3 retries |
| **Config fix needed** (allowlist, certs, specRef) | Fix config, then retry |
| **Code fix needed** (type verification, verdict parse) | Fix code, run tests, then retry |
| **Consent required** (native review) | Human must grant consent |
| **Non-retryable** (max retries, corrupt state) | Manual intervention |

## Open questions

- Should there be a structured error code enum in TypeScript for programmatic handling?
- Is there a need for error telemetry / metrics export?
- Should the blackboard expose a health check endpoint?