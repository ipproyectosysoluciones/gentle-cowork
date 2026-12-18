---
title: Zero-Trust — multi-node transport security
owner: gentle-cowork-team
sources:
  - src/zero-trust/
  - src/ws/
verified: 6c2f540
status: current
---

# Zero-Trust

The **zero-trust** layer secures multi-node communication (Phase 5) between master and worker Pi sessions. It implements mutual TLS (mTLS), allowlist-based worker authorization, per-role message permissions, rate limiting, and audit logging — following the T5.7 specification.

## Purpose

- Authenticate workers via x509 certificates (mTLS)
- Authorize workers via allowlist
- Enforce per-role message send/receive permissions
- Protect against DoS (size limits, depth limits, rate limits)
- Audit all admin mutating actions

## Components (C4 level 3)

```mermaid
flowchart TB
    subgraph transport["Transport Layer"]
        mtls["mTLS (C1, C6)\nnode-forge certs"]
        ws_server["WS Server\nport 4318/4322"]
        ws_client["WS Client"]
    end
    
    subgraph authz["Authorization"]
        allowlist["AllowlistStore\nallowlist.json"]
        role_perms["RolePermissions\nsend/receive matrix"]
        attestation["HMAC Attestation\nROLE_ATTESTATION_SECRET"]
    end
    
    subgraph hardening["Hardening (C3, C5, C7, C9)"]
        msg_limit["Message Size Limit\n1 MB (C3)"]
        json_depth["JSON Depth Limit\n32 levels (C5)"]
        rate_limit["Connection Rate Limit\nMAX_CONNECTIONS=1000 (C7)"]
        text_limit["Inbound Text Limit\n10 KB (C9, M3)"]
    end
    
    subgraph admin["Admin API (L1, L2, M1)"]
        admin_server["HTTP on same port\n4319"]
        admin_rate["Token Bucket\n60 req/min/IP (M1)"]
        audit_log["Audit Log\nmutating actions (L2)"]
        sec_headers["Security Headers\n(L1)"]
    end
    
    ws_server --> mtls
    ws_server --> allowlist
    ws_server --> role_perms
    ws_server --> hardening
    ws_server --> admin_server
    admin_server --> admin_rate
    admin_server --> audit_log
    admin_server --> sec_headers
    role_perms --> attestation
```

| Component | Responsibility | Code |
|---|---|---|
| `AllowlistStore` | Worker allowlist (nodeId, capabilities[]) | `src/zero-trust/allowlist.ts` |
| `RolePermissions` | Per-role send/receive matrix + HMAC | `src/zero-trust/role-permissions.ts` |
| `crypto.ts` | Certificate generation, verification, fence | `src/zero-trust/crypto.ts` |
| `mtls.ts` | mTLS server creation, cert loading | `src/zero-trust/mtls.ts` |
| `server.ts` | WS + HTTPS server, registration, routing | `src/zero-trust/server.ts` |
| `protocol.ts` | WS message type definitions | `src/ws/protocol.ts` |

## Depends on / used by

- **Uses:** `node-forge` (certs), `ws` (WebSocket), `node:crypto` (HMAC), `node:https` (TLS)
- **Used by:** `src/orchestrator/master.ts`, `src/orchestrator/worker.ts`, `scripts/launch-remote-worker.ts`

## See also

[Data](data.md) · [States](states.md) · [Flows](flows.md) · [Auth](../../security/auth.md) · [Threat Model](../../security/threat-model.md) · [Orchestrator](../orchestrator/README.md) · ADRs: [0001](../../adr/0001-gentle-cowork-as-domain-layer.md)