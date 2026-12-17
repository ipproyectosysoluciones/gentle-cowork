---
title: Zero-Trust — data
owner: gentle-cowork-team
sources:
  - src/zero-trust/allowlist.ts
  - src/zero-trust/role-permissions.ts
  - src/zero-trust/crypto.ts
  - src/zero-trust/mtls.ts
  - src/zero-trust/server.ts
  - src/ws/protocol.ts
verified: 6c2f540
status: current
---

# Zero-Trust — data

## Allowlist Entry

```typescript
interface AllowlistEntry {
  nodeId: string;           // Unique worker identifier
  capabilities: string[];   // ["planner", "implementer", "verifier"]
  addedAt: string;          // ISO timestamp
}
```

**Storage:** `allowlist.json` (atomic write via temp + rename)

```json
{
  "version": 1,
  "allowlist": {
    "worker-node-1": {
      "nodeId": "worker-node-1",
      "capabilities": ["implementer", "verifier"],
      "addedAt": "2026-01-15T10:30:00.000Z"
    }
  }
}
```

## Role Permissions Matrix

### Send permissions

| Role | `welcome` | `error` | `assign_step` | `step_result` | `heartbeat` | `lease_request` | `lease_release` |
|---|---|---|---|---|---|---|---|
| `planner` | ✓ | ✓ | ✓ | — | — | — | — |
| `implementer` | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| `worker` | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| `verifier` | ✓ | ✓ | — | — | — | — | — |

### Receive permissions

| Role | `welcome` | `error` | `assign_step` | `step_result` | `heartbeat` | `lease_grant` |
|---|---|---|---|---|---|---|
| `planner` | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| `implementer` | ✓ | ✓ | ✓ | — | ✓ | ✓ |
| `worker` | ✓ | ✓ | ✓ | — | ✓ | ✓ |
| `verifier` | ✓ | ✓ | — | ✓ | ✓ | — |

**Code:** `src/zero-trust/role-permissions.ts:RoleSendPermissions`, `RoleReceivePermissions`

## HMAC Attestation

| Field | Value |
|---|---|
| **Algorithm** | HMAC-SHA256 |
| **Secret** | `ROLE_ATTESTATION_SECRET` (base64, 32 bytes) or random |
| **Payload** | `${role}:${messageType}:${allowed}:${timestamp}` |
| **Verification** | Timing-safe compare + timestamp freshness (60s default) |
| **Functions** | `createAttestation()`, `verifyAttestation()`, `validateRoleSendWithAttestation()`, `validateRoleReceiveWithAttestation()` |

## Certificates

### CA Certificate

| Property | Value |
|---|---|
| **Common Name** | `gentle-cowork-ca` |
| **Key Size** | 4096-bit RSA |
| **Validity** | 10 years |
| **Extensions** | `basicConstraints: CA=true, pathLenConstraint=0`, `keyUsage: keyCertSign, cRLSign` |
| **File** | `ca.pem` (project root, generated on first server start) |

### Server Certificate

| Property | Value |
|---|---|
| **Common Name** | `gentle-cowork-test` |
| **Key Size** | 2048-bit RSA |
| **Validity** | 1 year |
| **SANs** | `localhost`, `127.0.0.1` |
| **Extensions** | `basicConstraints: CA=true`, `keyUsage: digitalSignature, keyEncipherment, dataEncipherment`, `extendedKeyUsage: serverAuth, clientAuth` |

### Worker Certificates

Signed by CA via `signCertificate(csrPem, caCertPem, caKeyPem, daysValid)`

## WS Protocol Messages

From `src/ws/protocol.ts`:

```typescript
type WSMessage =
  | RegisterWorker      // {type: "register_worker", nodeId, role, capabilities}
  | Welcome             // {type: "welcome", protocol, serverNodeId}
  | AssignStep          // {type: "assign_step", assignmentId, contractId, stepIndex, objective, scope, criteria, specRef}
  | StepResult          // {type: "step_result", assignmentId, verdict, artifacts, report}
  | Heartbeat           // {type: "heartbeat", nodeId, timestamp}
  | LeaseRequest        // {type: "lease_request", workerNodeId}
  | LeaseGrant          // {type: "lease_grant", granted, fence, expiresAt}
  | LeaseRelease        // {type: "lease_release", workerNodeId, leaseId}
  | ErrorMessage;       // {type: "error", code, message}
```

## Server Configuration

| Parameter | Value | Source |
|---|---|---|
| `MAX_CONNECTIONS` | 1000 | `src/zero-trust/server.ts` |
| `REGISTRATION_TIMEOUT_MS` | 1000 | `src/zero-trust/server.ts` |
| `TEST_PORT` | 4322 (env) | `process.env.TEST_PORT` |
| `LEASE_TTL_MS` | 30000 | `src/zero-trust/server.ts` (hardcoded in `lease_grant`) |

## Admin API Endpoints

All mutating endpoints require POST, rate limited (60/min/IP), audit logged:

| Endpoint | Action | Audit log |
|---|---|---|
| `/api/admin/allowlist` | Update allowlist | `admin:allowlist:update` |
| `/api/admin/pair/start` | Start pairing | `admin:pair:start` |
| `/api/admin/pair/regenerate` | Regenerate pairing | `admin:pair:regenerate` |
| `/api/admin/pair/cancel` | Cancel pairing | `admin:pair:cancel` |
| `/api/admin/verify` | Verify worker | `admin:verify` |
| `/api/admin/unpair` | Unpair worker | `admin:unpair` |

## Security Headers (L1)

Always present on all HTTP responses:

| Header | Value |
|---|---|
| `x-content-type-options` | `nosniff` |
| `x-frame-options` | `DENY` |
| `content-security-policy` | `default-src 'none'; frame-ancestors 'none'` |

## Open questions

- Should allowlist support wildcard capabilities (`*`)?
- Is there a need for certificate revocation (CRL/OCSP)?
- Should worker certificates have shorter validity (rotation)?
- Is the 30s lease TTL appropriate for all network conditions?