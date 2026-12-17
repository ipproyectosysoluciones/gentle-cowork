---
title: Zero-Trust — states
owner: gentle-cowork-team
sources:
  - src/zero-trust/server.ts
  - src/zero-trust/allowlist.ts
  - src/zero-trust/role-permissions.ts
verified: 6c2f540
status: current
---

# Zero-Trust — states

## WS Connection lifecycle

```mermaid
stateDiagram-v2
    [*] --> connecting : WebSocket connection attempt
    connecting --> tls_handshake : TCP connected
    tls_handshake --> verifying_cert : TLS ClientHello
    verifying_cert --> registering : mTLS verified (CA match)
    registering --> registered : register_worker accepted
    registered --> active : welcome received
    active --> stale : 3 missed heartbeats
    active --> disconnected : WS close / error
    stale --> disconnected : force close
    disconnected --> [*]
```

## Worker Registration states

```mermaid
stateDiagram-v2
    [*] --> not_registered : worker starts
    not_registered --> checking_allowlist : register_worker received
    checking_allowlist --> denied : not in allowlist
    checking_allowlist --> registered : in allowlist
    denied --> [*] : connection closed
    registered --> active : welcome sent
    active --> stale : heartbeat timeout
    active --> disconnected : explicit close
    stale --> [*] : cleaned up
    disconnected --> [*]
```

## Lease states

```mermaid
stateDiagram-v2
    [*] --> requested : lease_request
    requested --> granted : lease_grant (fence, expiresAt)
    granted --> active : worker uses for step
    active --> released : lease_release
    active --> expired : now > expiresAt
    released --> [*]
    expired --> [*]
```

## Admin API rate limit bucket states

```mermaid
stateDiagram-v2
    [*] --> full : new IP (60 tokens)
    full --> consuming : request received
    consuming --> full : refill (1 token/sec)
    consuming --> empty : tokens = 0
    empty --> full : refill over time
    empty --> rate_limited : request while empty
    rate_limited --> empty : refill
```

## Code that performs transitions

| Transition | Code | Notes |
|---|---|---|
| `connecting` → `tls_handshake` | `ws` library | TCP connect |
| `tls_handshake` → `verifying_cert` | `https` server | TLS handshake |
| `verifying_cert` → `registering` | `mtls.ts` verifyCallback | CA cert match |
| `registering` → `registered` | `server.ts:handleRegistration` | `allowlistStore.isAllowed(nodeId)` |
| `registering` → `denied` | `handleRegistration` | Not in allowlist → close |
| `registered` → `active` | `handleRegistration` | `welcome` sent |
| `active` → `stale` | `HeartbeatMonitor` | 3 missed heartbeats (30s) |
| `active` → `disconnected` | WS `close`/`error` event | Cleanup |
| `requested` → `granted` | `server.ts:handleLeaseRequest` | `LeaseManager.grant()` |
| `granted` → `active` | Worker uses lease | Implicit |
| `active` → `released` | `server.ts` lease_release | `LeaseManager.release()` |
| `active` → `expired` | Lazy check on next request | `now > expiresAt` |
| `full` → `consuming` | `AdminRateLimiter.tryConsume()` | Token decremented |
| `consuming` → `empty` | Tokens exhausted | 60 requests used |
| `empty` → `rate_limited` | Request while empty | 429 response |

## Findings (code vs diagram)

> Inferred: Lease expiry is checked lazily (on next lease request), not by a background timer. The `expired` state is transient.

> Inferred: Heartbeat monitoring marks workers `stale` after 3 missed intervals; there's no explicit `stale` state in `WorkerRegistration` — it's inferred from `lastHeartbeat` age.

> Inferred: Admin rate limiter uses a simple token bucket per IP; no persistence across server restarts.

## Open questions

- Should there be a `graceful_shutdown` state for workers (finish current step)?
- Is there a need for distributed rate limiting (Redis-backed) for multi-master?
- Should lease renewal be automatic via heartbeat piggybacking?