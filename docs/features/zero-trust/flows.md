---
title: Zero-Trust — flows
owner: gentle-cowork-team
sources:
  - src/zero-trust/server.ts
  - src/zero-trust/allowlist.ts
  - src/zero-trust/role-permissions.ts
  - src/zero-trust/crypto.ts
  - src/ws/protocol.ts
verified: 6c2f540
status: current
---

# Zero-Trust — flows

## Flow 1: Worker registration (mTLS + allowlist)

```mermaid
sequenceDiagram
    participant Worker as LocalWorker
    participant WS as WS Transport
    participant Server as WS Server (Master)
    participant Allowlist as AllowlistStore
    participant Registry as WorkerRegistry
    
    Worker->>WS: connect(wss://master:4318)
    WS->>Server: TLS handshake (mTLS)
    Note over Server: verifyCallback checks\ncert fingerprint vs CA
    Worker->>WS: register_worker {nodeId, role, capabilities}
    WS->>Server: handleRegistration
    Server->>Allowlist: isAllowed(nodeId)
    alt Allowed
        Allowlist-->>Server: true
        Server->>Registry: register(nodeId, role, capabilities, ws)
        Server->>WS: welcome {protocol, serverNodeId}
        WS->>Worker: deliver welcome
        Worker->>Worker: status = registered
    else Not allowed
        Allowlist-->>Server: false
        Server->>WS: error {code: "not_allowlisted"}
        WS->>Worker: deliver error
        Worker->>Worker: connection closed
    end
```

## Flow 2: Message routing with role validation

```mermaid
sequenceDiagram
    participant Sender as Worker A
    participant WS as WS Transport
    participant Server as WS Server
    participant Perms as RolePermissions
    participant Recipient as Worker B
    
    Sender->>WS: assign_step {workerNodeId: "B", ...}
    WS->>Server: handleAssignStep
    Server->>Server: getNodeIdForConnection(senderWs)
    Server->>Registry: get senderInfo (role)
    Server->>Perms: validateRoleSend(senderRole, "assign_step")
    alt Send allowed
        Perms-->>Server: {allowed: true}
        Server->>Registry: get targetInfo (role)
        Server->>Perms: validateRoleReceive(targetRole, "assign_step")
        alt Receive allowed
            Perms-->>Server: {allowed: true}
            Server->>WS: forward to targetWs
            WS->>Recipient: deliver assign_step
        else Receive denied
            Perms-->>Server: {allowed: false, reason}
            Server->>Sender: error {code: "unauthorized_target"}
        end
    else Send denied
        Perms-->>Server: {allowed: false, reason}
        Server->>Sender: error {code: "unauthorized_role"}
    end
```

## Flow 3: Step result broadcast to planners/verifiers

```mermaid
sequenceDiagram
    participant Worker as Implementer
    participant WS as WS Transport
    participant Server as WS Server
    participant Perms as RolePermissions
    participant Planner
    participant Verifier
    
    Worker->>WS: step_result {assignmentId, verdict, artifacts, report}
    WS->>Server: handleStepResult
    Server->>Server: getNodeIdForConnection(senderWs)
    Server->>Registry: get senderInfo (role)
    Server->>Perms: validateRoleSend(senderRole, "step_result")
    alt Send allowed
        loop For each registered node
            Server->>Registry: get nodeInfo (role)
            alt role = planner OR role = verifier
                Server->>Perms: validateRoleReceive(role, "step_result")
                alt Receive allowed
                    Perms-->>Server: {allowed: true}
                    Server->>WS: forward to nodeWs
                    WS->>Planner/Verifier: deliver step_result
                end
            end
        end
    end
```

## Flow 4: Lease request and grant

```mermaid
sequenceDiagram
    participant Worker
    participant WS
    participant Server
    participant LeaseMgr as LeaseManager
    
    Worker->>WS: lease_request {workerNodeId}
    WS->>Server: handleLeaseRequest
    Server->>LeaseMgr: grant(workerNodeId)
    LeaseMgr->>LeaseMgr: fence = generateFence() (Date.now())
    LeaseMgr->>LeaseMgr: expiresAt = now + 30s
    LeaseMgr-->>Server: {fence, expiresAt}
    Server->>WS: lease_grant {granted: true, fence, expiresAt}
    WS->>Worker: deliver lease_grant
    Worker->>Worker: store lease, use for step execution
```

## Flow 5: Heartbeat and stale detection

```mermaid
sequenceDiagram
    participant Worker
    participant WS
    participant Server
    participant Registry as WorkerRegistry
    participant Monitor as HeartbeatMonitor
    participant Master as MasterOrchestrator
    
    loop Every 10s
        Worker->>WS: heartbeat {nodeId, timestamp}
        WS->>Server: handleHeartbeat (implicit in message handling)
        Server->>Registry: updateLastHeartbeat(nodeId)
    end
    
    Note over Monitor: Background check every 10s
    Monitor->>Registry: getAllWorkers()
    alt lastHeartbeat > 30s ago
        Monitor->>Registry: markStale(nodeId)
        Monitor->>Master: onWorkerStale(nodeId)
        Master->>Master: reassign pending assignments
        Master->>Master: mark worker assignments failed
    end
```

## Flow 6: Admin API mutating request

```mermaid
sequenceDiagram
    participant Client
    participant Server as HTTPS Server
    participant RateLimiter as AdminRateLimiter
    participant Audit as Audit Log
    participant Allowlist as AllowlistStore
    
    Client->>Server: POST /api/admin/allowlist
    Server->>Server: Apply security headers (L1)
    Server->>RateLimiter: tryConsume(clientIP)
    alt Rate limited
        RateLimiter-->>Server: false
        Server->>Client: 429 {error: "rate limited"}
        Server->>Audit: auditLog("admin:rate_limited", ip)
    else OK
        RateLimiter-->>Server: true
        Server->>Allowlist: update (stub)
        Server->>Audit: auditLog("admin:allowlist:update", ip)
        Server->>Client: 200 {success: true}
    end
```

## Flow 7: Certificate generation and verification

```mermaid
sequenceDiagram
    participant Server as WS Server start
    participant Crypto as crypto.ts
    participant FS as Filesystem
    
    Server->>FS: readFile("ca.pem")
    alt CA exists
        FS-->>Server: CA cert
    else CA missing
        Server->>Crypto: generateCACertificate()
        Crypto-->>Server: {cert, key}
        Server->>FS: writeFile("ca.pem", cert)
    end
    
    Server->>Crypto: generateCertificate({commonName: "gentle-cowork-test"})
    Crypto-->>Server: {cert, key}
    
    Server->>Server: createMTLSServerWithCallback({cert, key, ca: caCert})
    Note over Server: verifyCallback verifies\nclient cert against CA
```

## Flow 8: Remote worker provisioning

```mermaid
sequenceDiagram
    participant User
    participant Launcher as launch-remote-worker.ts
    participant VPS as Remote VPS (SSH)
    participant Docker as Docker on VPS
    participant Worker as Worker Container
    participant Master as Master Pi session
    
    User->>Launcher: npm run worker:remote -- --host X --user Y --token Z
    Launcher->>VPS: SSH connect
    Launcher->>VPS: Install Docker (if missing)
    Launcher->>VPS: Write /etc/gentle-cowork/worker.env (0600)
    Launcher->>Docker: docker run --restart unless-stopped gentle-cowork-worker
    Docker->>Worker: Start container
    Worker->>Worker: LocalWorker.connect(masterUrl)
    Worker->>Master: WS register_worker
    Master->>Master: Allowlist check + registration
    Launcher->>Master: Verify worker on blackboard
    Launcher-->>User: "Worker provisioned and registered"
```

## Open questions

- Should lease renewal be automatic (extend on heartbeat)?
- Is there a need for a "drain" mode for graceful worker shutdown?
- Should the admin API support batch operations?
- Is the 10KB inbound text limit appropriate for all message types?