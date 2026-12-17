---
title: Data classification
owner: gentle-cowork-team
sources:
  - src/blackboard.ts
  - src/types.ts
  - src/zero-trust/allowlist.ts
  - src/herdr-state.ts
  - src/orchestrator/master.ts
  - src/orchestrator/worker.ts
  - .pi/gentle-ai/runtime-guardrails.json
verified: 6c2f540
status: current
---

# Data classification

gentle-cowork is an **orchestration extension** — it does not process user business data. It handles **operational metadata** for delegation coordination. All data is classified as **internal** or **restricted (credentials)**.

| Data | Class | Where it lives | Who can read it | Encrypted at rest / in transit | Retention |
|---|---|---|---|---|---|
| **TaskContract** (objective, scope, criteria, status, history) | internal | `.gentle-cowork/blackboard.json` | Master session, worker sessions (via WS) | no / yes (mTLS) | Until manual cleanup |
| **Lease fence tokens** (cryptographic nonces) | restricted | `TaskContract.leaseFence`, WS `lease_grant` | Master, assigned worker | no / yes (mTLS) | TTL: 30s (configurable) |
| **DecisionGraph** (nodes, edges, affected contracts, code refs) | internal | `.gentle-cowork/blackboard.json` (decisions) | Master session, worker sessions (via WS) | no / yes (mTLS) | Until manual cleanup |
| **TechDebtGraph** (nodes, edges, severity, state, affected contracts, code refs) | internal | `.gentle-cowork/blackboard.json` (techDebt) | Master session, worker sessions (via WS) | no / yes (mTLS) | Until manual cleanup |
| **Worker allowlist** (nodeId, capabilities) | internal | `allowlist.json` | Master process | no / N/A (local file) | Until manual cleanup |
| **Worker capabilities** (planner/implementer/verifier) | internal | `allowlist.json`, WS registration | Master, WS server | no / yes (mTLS) | Until manual cleanup |
| **Herdr session state** (lifecycle events) | internal | `~/.herdr/sessions/<session-id>.json` | Session owner | no / N/A (local file) | Until manual cleanup |
| **API keys / model credentials** (OPENAI_API_KEY, ANTHROPIC_API_KEY, NVIDIA_API_KEY) | **restricted** | `~/.env` (sourced by `.zshenv`), `/etc/gentle-cowork/worker.env` (0600) | Process that loads them | no / N/A (env vars) | Until rotated |
| **CA certificate / private key** | **restricted** | `ca.pem` (project root), generated in memory | Master server process | no / N/A (local file) | Until regenerated |
| **Role attestation secret** (HMAC key) | **restricted** | `ROLE_ATTESTATION_SECRET` env var | Master process | no / N/A (env var) | Until rotated |
| **Launcher logs** (stderr, contract transitions) | internal | Console / Pi session logs | Developer | no / N/A (local) | Session lifetime |
| **Dogfood shared directory** (blackboard copy) | internal | `/tmp/...` or `--shared-dir` | Master + worker processes | no / yes (mTLS if remote) | Until manual cleanup |
| **WS messages** (assign_step, step_result, heartbeat) | internal | In-memory, WS frames | Connected peers | no / yes (mTLS) | Transient |
| **Profile fallbacks config** | internal | `profile-fallbacks.json` | Pi session | no / N/A (local file) | Until changed |
| **Command guardrails config** | internal | `.pi/gentle-ai/runtime-guardrails.json` | Pi session | no / N/A (local file) | Until changed |

## Classification definitions

| Class | Meaning | Examples |
|---|---|---|
| **public** | Safe to share externally | None in this project |
| **internal** | Operational metadata, not sensitive | TaskContract, allowlist, Herdr state, logs |
| **restricted** | Credentials, secrets, cryptographic keys | API keys, CA private key, attestation secret |

## Encryption summary

| Channel | Encryption |
|---|---|
| **Master ↔ Worker (WS)** | mTLS (TLS 1.3, mutual auth) — **C1, C6** |
| **Admin API (HTTP)** | TLS (same server as WS) — **C6** |
| **Local file reads** | None (OS file permissions) |
| **Environment variables** | None (process memory) |

## Data flows

```mermaid
flowchart LR
    subgraph master["Master Pi session"]
        board["Blackboard<br/>(.gentle-cowork/blackboard.json)"]
        decisions["DecisionGraph<br/>(blackboard.decisions)"]
        tech_debt["TechDebtGraph<br/>(blackboard.techDebt)"]
        allowlist["Allowlist<br/>(allowlist.json)"]
        herdr["Herdr state<br/>(~/.herdr/)"]
        api_keys["API keys<br/>(~/.env)"]
        attest_secret["Attestation secret<br/>(env)"]
        ca["CA cert/key<br/>(ca.pem)"]
    end
    
    subgraph worker["Worker Pi session"]
        worker_env["Worker env<br/>(/etc/gentle-cowork/worker.env)"]
    end
    
    subgraph transport["Transport (mTLS)"]
        ws["WS frames"]
    end
    
    board <-->|"persist/load"| master
    decisions <-->|"persist/load"| master
    tech_debt <-->|"persist/load"| master
    allowlist <-->|"load/save"| master
    herdr <-->|"write"| master
    api_keys -.->|"process env"| master
    attest_secret -.->|"process env"| master
    ca -.->|"TLS config"| ws
    worker_env -.->|"container env"| worker
    master <--->|"mTLS"| ws <--->|"mTLS"| worker
```

## Open questions

- Should TaskContract history be pruned automatically after N entries or TTL?
- Is there a need to encrypt the blackboard file at rest for compliance?
- Should API keys be rotated automatically via a secret manager integration?