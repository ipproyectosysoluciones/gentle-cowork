---
title: Threat model (STRIDE)
owner: gentle-cowork-team
sources:
  - src/zero-trust/
  - src/ws/
  - src/blackboard.ts
  - src/gentle-cowork.ts
  - src/subagent.ts
  - .pi/gentle-ai/runtime-guardrails.json
verified: 6c2f540
status: current
---

# Threat model (STRIDE)

Trust boundaries and STRIDE analysis for gentle-cowork's multi-node orchestration.

```mermaid
flowchart LR
    subgraph dev["Developer machine (trusted)"]
        pi["Pi / gentle-shell session"]
        ext["gentle-cowork extension"]
        board["Blackboard file"]
        env["~/.env (API keys)"]
    end
    
    subgraph net["Network (untrusted)"]
        ws["WS transport (mTLS)"]
        admin["Admin API (TLS)"]
    end
    
    subgraph remote["Remote VPS (semi-trusted)"]
        worker["Worker Pi session (Docker)"]
        worker_env["/etc/gentle-cowork/worker.env"]
    end
    
    pi --> ext
    ext --> board
    ext --> env
    ext -.->|"spawns subagents"| pi
    pi <--->|"mTLS"| ws <--->|"mTLS"| worker
    pi <--->|"TLS"| admin
    worker --> worker_env
```

| Boundary | Threat (STRIDE) | Example scenario | Mitigation in place (code) | Gap / action |
|---|---|---|---|---|
| **Developer → Pi session** (local) | **Spoofing** | Malicious tool impersonates Pi to load extension | Extension only loads via `pi -e`; Pi validates extension signature | — |
| | **Tampering** | Modified extension code injected | TypeScript strict, tests gate, `release-please` from Conventional Commits | — |
| | **Repudiation** | Developer denies running a command | Launcher logs (stderr) capture all `/cowork-*` commands with timestamps | No signed audit trail |
| | **Info disclosure** | API keys leaked via logs | Keys only in `~/.env`, never logged; `log-sanitizer.ts` strips secrets | Verify sanitizer covers all paths |
| | **DoS** | Infinite loop in extension blocks Pi | Extension runs in Pi's event loop; no async blocking without timeout | — |
| | **Elevation** | Extension accesses files outside scope | Extension uses only Pi ExtensionAPI; no direct FS access beyond blackboard | — |
| **Pi session → Blackboard** (local file) | **Spoofing** | Malicious process writes fake contracts | File locking (`.lock` + random suffix), version counter, lease fence | No file integrity signature |
| | **Tampering** | Corrupted blackboard JSON | Atomic write (temp + rename), version counter detects conflicts | No checksum/hash verification on read |
| | **Repudiation** | Contract history modified | `TaskContract.history` array with version, timestamp, nodeId, leaseFence | History can be rewritten if file access |
| | **Info disclosure** | Blackboard readable by other users | OS file permissions (default 0644); developer controls machine | Consider 0600 for sensitive envs |
| | **DoS** | Lock file held indefinitely | Lock uses random suffix, short critical section | No lock timeout / deadlock detection |
| | **Elevation** | Process escalates via blackboard | Blackboard only stores orchestration metadata | — |
| **Master ↔ Worker (WS, mTLS)** | **Spoofing** | Attacker presents fake cert | mTLS (C1): both sides verify cert against shared CA; `verifyCallback` checks allowlist | CA compromise = full spoofing |
| | **Tampering** | Message modified in transit | TLS 1.3 AEAD (AES-GCM/ChaCha20-Poly1305) | — |
| | **Repudiation** | Sender denies sending message | HMAC attestation on role checks (optional); audit log on Admin API | No non-repudiation for WS messages |
| | **Info disclosure** | Passive sniffing | mTLS encrypts all traffic (C1, C6) | — |
| | **DoS** | Connection flood, large messages | `MAX_CONNECTIONS=1000`, message size limit 1MB (C3), JSON depth 32 (C5), inbound text 10KB (C9) | No per-connection rate limit on WS |
| | **Elevation** | Worker sends unauthorized message type | Per-role send/receive validation (L1-L2); `validateRoleSend/Receive` | Role confusion if allowlist corrupted |
| **Admin API (HTTP, TLS)** | **Spoofing** | Unauthorized caller | Bound to 127.0.0.1; no public exposure; mTLS cert required | No API key / OAuth |
| | **Tampering** | Request modified | TLS encryption | — |
| | **Repudiation** | Admin denies action | Audit log (L2) with timestamp, action, IP | Logs local, not tamper-proof |
| | **Info disclosure** | Error leaks stack trace | Generic error responses; security headers (L1) hide server info | — |
| | **DoS** | Request flood | Token bucket 60 req/min/IP (M1); security headers (L1) | No distributed rate limiting |
| | **Elevation** | Non-admin calls mutating endpoint | All mutating endpoints require POST; rate limited; audit logged | No role-based access control (all mutating = admin) |
| **Remote VPS → Worker container** | **Spoofing** | Compromised VPS runs fake worker | SSH key auth for provisioning; Docker `--restart unless-stopped` | VPS root = full control |
| | **Tampering** | Worker env modified | `/etc/gentle-cowork/worker.env` mode 0600 | Host root can read |
| | **Repudiation** | Worker denies execution | Blackboard records `step_result` with worker nodeId | Worker could be impersonated if cert stolen |
| | **Info disclosure** | API keys in worker env | Worker env file 0600; only worker container reads | Host root, Docker daemon can read |
| | **DoS** | Worker crashed / OOM | Docker restart policy; master detects via heartbeat | No resource limits (CPU/memory) set |
| | **Elevation** | Worker escapes container | Standard Docker isolation; non-root user in container | No gVisor / Kata Containers |
| **Subagent spawn (`pi --mode rpc`)** | **Spoofing** | Malicious subagent command | Subagent inherits model config from parent; `GENTLE_COWORK_ROLE=1` prevents re-chaining | No subagent identity verification |
| | **Tampering** | Subagent modifies parent state | Flat tree: subagents never spawn sub-subagents; blackboard is only shared state | — |
| **DecisionGraph / TechDebtGraph (blackboard)** | **Spoofing** | Malicious process writes fake decisions/debt | File locking, version counter, lease fence; validation on read (`validateDecisionGraph`, `validateTechDebtGraph`) | No file integrity signature |
| | **Tampering** | Corrupted decision/debt graph JSON | Atomic write (temp + rename), version counter detects conflicts; validation on read | No checksum/hash verification on read |
| | **Repudiation** | Decision/debt history modified | Graph version counter, timestamp; nodes/edges never deleted, only added | History can be rewritten if file access |
| | **Info disclosure** | Decision/debt graph readable by other users | OS file permissions (default 0644); developer controls machine | Consider 0600 for sensitive envs |
| | **DoS** | Lock file held indefinitely during graph writes | Lock uses random suffix, short critical section | No lock timeout / deadlock detection |
| | **Elevation** | Process escalates via graph manipulation | Graphs only store architectural metadata; validation rejects invalid edges (cycle detection) | — |
| | **Repudiation** | Subagent result unverified | Verifier validates per S#; native review integration | — |
| | **Info disclosure** | Subagent leaks data via logs | Subagent stderr goes to launcher log; `log-sanitizer.ts` | — |
| | **DoS** | Subagent hangs | `READINESS_ATTEMPTS=15`, `READINESS_DELAY_MS=2000`, `VERIFY_TIMEOUT_MS=300s`, `CHAIN_TIMEOUT_MS=900s` | Timeouts are generous |
| | **Elevation** | Subagent escapes role permissions | Role is prompt-enforced; `GENTLE_COWORK_ROLE` guard prevents nested orchestration | Prompt enforcement is not a hard boundary |

## STRIDE Summary by Component

| Component | S | T | R | I | D | E | Overall |
|---|---|---|---|---|---|---|---|
| Extension load | L | L | M | L | L | L | **Low** |
| Blackboard (contracts) | M | M | M | L | L | L | **Medium** |
| DecisionGraph / TechDebtGraph | M | M | M | L | L | L | **Medium** |
| WS Transport (mTLS) | L | L | M | L | M | L | **Low-Medium** |
| Admin API | L | L | M | L | M | L | **Low-Medium** |
| Remote Worker | M | M | M | M | M | M | **Medium** |
| Subagent Spawn | L | L | L | L | M | L | **Low** |

**Risk rating:** L=Low, M=Medium, H=High (based on likelihood × impact for developer-controlled infrastructure)

## Key mitigations (T5.7 Zero-Trust)

| ID | Mitigation | STRIDE covered | Status |
|---|---|---|---|
| C1 | mTLS with x509 certificates | S, T, I | ✅ |
| C3 | Message size limits (1MB) | D | ✅ |
| C5 | JSON depth limit (32) | D, T | ✅ |
| C6 | wss:// TLS config | S, T, I | ✅ |
| C7 | Rate limiting (WS connections) | D | ✅ |
| C9 | Inbound message text length limits (10KB) | D, T | ✅ |
| L1 | Security headers on Admin API | I, E | ✅ |
| L2 | Audit log for admin mutating actions | R | ✅ |
| L3 | Application-level ping/pong | D | ✅ |
| M1 | Rate limiting for admin mutating endpoints | D | ✅ |
| M3 | Explicit inbound message text length limits | D, T | ✅ |

## Open questions

- Should the blackboard use a signed Merkle tree for tamper-evident history?
- Is there a need for certificate pinning / HPKP for mTLS?
- Should worker containers run with resource limits (CPU, memory)?
- Should the Admin API support mutual TLS client cert authentication?
- Is there a threat from a compromised developer machine (supply chain)?
- Should DecisionGraph/TechDebtGraph have separate file integrity signatures?
- Is there a need for decision/debt graph access control (who can add/edit)?