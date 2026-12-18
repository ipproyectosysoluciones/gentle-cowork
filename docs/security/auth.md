---
title: Authentication and authorization
owner: gentle-cowork-team
sources:
  - src/zero-trust/allowlist.ts
  - src/zero-trust/role-permissions.ts
  - src/zero-trust/server.ts
  - src/zero-trust/crypto.ts
  - src/zero-trust/mtls.ts
  - src/ws/protocol.ts
verified: 6c2f540
status: current
---

# Authentication and authorization

gentle-cowork implements a **zero-trust** security model for multi-node communication (Phase 5). There is no traditional user authentication — the system authenticates **worker nodes** via mTLS certificates and an allowlist, then enforces **per-role message permissions**.

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant Master as Master Pi session
    participant WS as WS Server (mTLS)
    participant Worker as Worker Pi session
    participant Allowlist as Allowlist store
    
    Dev->>Master: npm run worker:remote (provisions VPS)
    Master->>Allowlist: addWorker(nodeId, capabilities)
    Worker->>WS: TLS handshake (client cert)
    WS->>Worker: TLS handshake (server cert)
    WS->>Allowlist: verify client cert fingerprint
    Worker->>WS: register {nodeId, role, capabilities}
    WS->>Allowlist: isAllowed(nodeId)
    Allowlist-->>WS: allowed
    WS->>Worker: welcome {protocol, serverNodeId}
    Worker->>WS: assign_step / step_result / heartbeat / lease_request
    WS->>RolePermissions: validateRoleSend/Receive(role, msgType)
    RolePermissions-->>WS: allowed/denied
    WS->>Target: route message (if allowed)
```

## Worker node authentication (mTLS + Allowlist)

| Layer | Mechanism | Code |
|---|---|---|
| **Transport** | mTLS (mutual TLS) — both client and server present certificates signed by shared CA | `src/zero-trust/mtls.ts`, `src/zero-trust/server.ts` |
| **Certificate validation** | Custom verifyCallback checks certificate fingerprint against allowlist | `src/zero-trust/server.ts:verifyCallback` |
| **Allowlist** | JSON file (`allowlist.json`) with `nodeId`, `capabilities[]`, `addedAt` | `src/zero-trust/allowlist.ts:AllowlistStore` |
| **Registration** | Worker sends `register_worker` message with `nodeId`, `role`, `capabilities` | `src/zero-trust/server.ts:handleRegistration` |
| **Duplicate handling** | New registration replaces old connection for same `nodeId` | `src/zero-trust/server.ts:handleRegistration` |

## Per-role message permissions

Each role (planner, implementer, verifier, worker) has explicit **send** and **receive** permissions for each WebSocket message type.

| Message type | planner can send | planner can receive | implementer can send | implementer can receive | worker can send | worker can receive | verifier can send | verifier can receive |
|---|---|---|---|---|---|---|---|---|
| `welcome` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `error` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `assign_step` | ✓ | — | — | ✓ | — | ✓ | — | — |
| `step_result` | — | ✓ | ✓ | — | ✓ | — | — | ✓ |
| `heartbeat` | — | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ |
| `lease_request` | — | — | ✓ | — | ✓ | — | — | — |
| `lease_release` | — | — | ✓ | — | ✓ | — | — | — |
| `lease_grant` | — | ✓ | — | ✓ | — | ✓ | — | — |

**Code:** `src/zero-trust/role-permissions.ts:RoleSendPermissions`, `RoleReceivePermissions`

> Inferred: The `verifier` role doesn't send messages in the current flow — it receives `step_result` to make verdicts. The `planner` sends `assign_step` and receives `step_result`/`heartbeat`/`lease_grant`. The `implementer`/`worker` roles are symmetric for execution.

## HMAC attestation for role checks

Role permission validations can include an HMAC attestation for audit integrity:

- **Secret:** `ROLE_ATTESTATION_SECRET` env var (base64-encoded 32 bytes) or generated random
- **Payload:** `${role}:${messageType}:${allowed}:${timestamp}`
- **Algorithm:** HMAC-SHA256
- **Verification:** Timing-safe comparison + timestamp freshness (60s default)
- **Code:** `src/zero-trust/role-permissions.ts:createAttestation`, `verifyAttestation`

## Admin API authentication & authorization

The Admin API (port 4319, on same HTTPS server as WS) has **no user authentication** — it relies on:
- **Network isolation:** Bound to `127.0.0.1` only (not exposed publicly)
- **Rate limiting:** Token bucket, 60 req/min per IP (M1)
- **Security headers:** Always present (L1)
- **Audit logging:** Every mutating action logged with timestamp + IP (L2)

### Admin mutating endpoints (require POST)

| Endpoint | Action | Audit log entry |
|---|---|---|
| `/api/admin/allowlist` | Update allowlist | `admin:allowlist:update` |
| `/api/admin/pair/start` | Start pairing | `admin:pair:start` |
| `/api/admin/pair/regenerate` | Regenerate pairing | `admin:pair:regenerate` |
| `/api/admin/pair/cancel` | Cancel pairing | `admin:pair:cancel` |
| `/api/admin/verify` | Verify worker | `admin:verify` |
| `/api/admin/unpair` | Unpair worker | `admin:unpair` |

**Code:** `src/zero-trust/server.ts:server.on("request")`, `AdminRateLimiter`

## Certificate management

| Certificate | Purpose | Generation | Code |
|---|---|---|---|
| **CA certificate** | Signs worker/server certs | `generateCACertificate()` (4096-bit RSA, 10yr) | `src/zero-trust/crypto.ts` |
| **Server certificate** | WS server identity | `generateCertificate()` (2048-bit RSA, 1yr) | `src/zero-trust/crypto.ts` |
| **Worker certificates** | Client auth for workers | Signed by CA via `signCertificate()` | `src/zero-trust/crypto.ts` |
| **Verification** | `verifyCertificate(cert, caCert)` | forge PKI verify | `src/zero-trust/crypto.ts` |

**CA file:** `ca.pem` at project root (generated on first server start if missing)

## Secrets

| Secret | Where it lives | Who can read | Rotation |
|---|---|---|---|
| `ROLE_ATTESTATION_SECRET` | Environment variable (base64) | Master process only | Manual (redeploy) |
| CA private key | `ca.pem` (generated, not stored separately) | Server process | Regenerate CA + all certs |
| Worker env vars (`OPENAI_API_KEY`, etc.) | `/etc/gentle-cowork/worker.env` (mode 0600) | Worker container root | Manual (reprovision) |

> Inferred: The system is designed for **developer-controlled infrastructure** — the developer runs the master, provisions workers via SSH, and holds all secrets. There is no multi-tenant auth model.

## Open questions

- Should the Admin API support API key authentication for remote management?
- Is there a need for certificate revocation (CRL/OCSP) for compromised workers?
- Should the allowlist support expiration/TTL for temporary workers?