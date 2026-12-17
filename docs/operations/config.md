---
title: Configuration
owner: gentle-cowork-team
sources:
  - package.json
  - profile-fallbacks.json
  - .pi/gentle-ai/runtime-guardrails.json
  - src/zero-trust/allowlist.ts
  - src/subagent.ts
  - src/gentle-cowork.ts
  - scripts/launch-remote-worker.ts
verified: 6c2f540
status: current
---

## Configuration

gentle-cowork is configured via **environment variables**, **JSON config files**, and **Pi native settings**. No central config file — each component reads what it needs.

### Environment Variables

| Variable                  | Default                      | Effect                                              | Required in         | Secret? | Read in                              |
| ------------------------- | ---------------------------- | --------------------------------------------------- | ------------------- | ------- | ------------------------------------ |
| `OPENAI_API_KEY`          | —                            | OpenAI model access                                 | All (model calls)   | **yes** | `~/.env` → Pi session                |
| `ANTHROPIC_API_KEY`       | —                            | Anthropic model access                              | All (model calls)   | **yes** | `~/.env` → Pi session                |
| `NVIDIA_API_KEY`          | —                            | NVIDIA Nemotron model access                        | All (model calls)   | **yes** | `~/.env` → Pi session                |
| `OLLAMA_BASE_URL`         | `http://localhost:11434`     | Local Ollama endpoint                               | Local models        | no      | `~/.env` → Pi session                |
| `ROLE_ATTESTATION_SECRET` | Random 32 bytes              | HMAC key for role attestation                       | Master (multi-node) | **yes** | `src/zero-trust/role-permissions.ts` |
| `TEST_PORT`               | `4322`                       | WS/Admin API port (test)                            | WS server           | no      | `src/zero-trust/server.ts`           |
| `GENTLE_COWORK_ROLE`      | —                            | Set to `1` in role children to disable interception | Role subagents      | no      | `src/gentle-cowork.ts`               |
| `DOG_FOOD_SHARED_DIR`     | `/tmp/gentle-cowork-dogfood` | Shared blackboard dir for dogfood                   | Dogfood scripts     | no      | `scripts/dogfood-*.ts`               |
| `VERIFY_TIMEOUT_MS`       | `300000`                     | Verifier subagent timeout (5 min)                   | `/cowork-verify`    | no      | `src/gentle-cowork.ts`               |
| `CHAIN_TIMEOUT_MS`        | `900000`                     | Chain role turn timeout (15 min)                    | `/cowork-chain`     | no      | `src/gentle-cowork.ts`               |
| `READINESS_ATTEMPTS`      | `15`                         | Subagent readiness probes                           | Subagent spawn      | no      | `src/subagent.ts`                    |
| `READINESS_DELAY_MS`      | `2000`                       | Delay between readiness probes                      | Subagent spawn      | no      | `src/subagent.ts`                    |

### JSON Config Files

| File                                    | Purpose                                                           | Modified by            |
| --------------------------------------- | ----------------------------------------------------------------- | ---------------------- |
| `profile-fallbacks.json`                | Model fallback chains (e.g., Nemotron-3-Ultra → Nemotron-3-Super) | Developer              |
| `.pi/gentle-ai/runtime-guardrails.json` | Command guard policies for `/cowork-*` (confirm)                  | Developer / Pi         |
| `allowlist.json`                        | Worker allowlist (nodeId, capabilities[])                         | Master (via Admin API) |
| `package.json`                          | Dependencies, scripts, Pi extension entry, engines                | Developer              |
| `tsconfig.json`                         | TypeScript strict config                                          | Developer              |

#### profile-fallbacks.json

```json
{
  "kind": "gentle-pi.profile_model_fallbacks",
  "fallbacks": {
    "review-refuter": [
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "review-validator": [
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "review-readability": [
      "nvidia/llama-3.1-nemotron-70b-instruct"
    ],
    "review-reliability": [
      "nvidia/llama-3.1-nemotron-70b-instruct"
    ],
    "review-resilience": [
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "review-risk": [
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "jd-judge-a": [
      "nvidia/nemotron-3-ultra-550b-a55b",
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "jd-judge-b": [
      "nvidia/nemotron-3-ultra-550b-a55b",
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "jd-fix-agent": [
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "gentle-ai-verify": [
      "nvidia/nemotron-3-ultra-550b-a55b",
      "nvidia/nemotron-3-super-120b-a12b"
    ],
    "orchestrator": [
      "nan/deepseek-v4-flash",
      "nan/glm5.3",
      "nan/qwen3.8-flash"
    ],
    "gentle-ai-worker": [
      "nan/deepseek-v4-flash",
      "nan/glm5.3",
      "nan/mimo-v2.6-flash"
    ],
    "gentle-ai-explore": [
      "nan/deepseek-v4-flash",
      "nan/qwen3.8-flash",
      "nan/mimo-v2.6-flash"
    ]
  }
}
```

**Used by:** Pi native fallback chains (PI-T4)

#### .pi/gentle-ai/runtime-guardrails.json

```json
{
  "commandGuards": {
    "/cowork": "confirm",
    "/cowork-contract": "confirm",
    "/cowork-verify": "confirm",
    "/cowork-chain": "confirm",
    "/cowork-dogfood": "confirm"
  }
}
```

**Policy values:** `once`, `session`, `always`, `deny`, `confirm`
**Used by:** Pi native command guards (PI-T2)

#### allowlist.json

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

**Used by:** `src/zero-trust/allowlist.ts:AllowlistStore`, WS server registration

### Pi Native Settings (Not in Repo)

| Setting | Where | Purpose |
|---|---|---|
| Extension load | `pi -e ./src/gentle-cowork.ts` or `~/.pi/agent/extensions/` | Loads extension into session |
| Model provider/model | Pi session config (`ctx.model.provider`, `ctx.model.id`) | Passed to subagents via `SubagentSpawnOptions` |
| Session cwd | `pi` working directory | Blackboard path, contract `specRef` resolution |

### Remote Worker Provisioning Env Vars

Passed via `--env` to `worker:remote`, written to `/etc/gentle-cowork/worker.env` (mode 0600):

| Variable | Required | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | Yes | Model access for worker |
| `ANTHROPIC_API_KEY` | Optional | Fallback model |
| `NVIDIA_API_KEY` | Optional | Fallback model |
| `OLLAMA_BASE_URL` | Optional | Local model endpoint |
| `ROLE_ATTESTATION_SECRET` | Optional | If worker does role validation |
| `TEST_PORT` | Optional | WS port if different |

### Configuration Precedence

1. **Environment variables** (highest) — `~/.env` sourced by shell, passed to Pi
2. **JSON config files** — `profile-fallbacks.json`, `allowlist.json`, guardrails
3. **Pi session context** — `ctx.model`, `ctx.cwd` passed to extension
4. **Code defaults** — Hardcoded fallbacks in TypeScript

### Open Questions

- Should there be a single `gentle-cowork.config.json` to unify scattered JSON files?
- Is there a need for environment-specific configs (dev/staging/prod)?
- Should `allowlist.json` support wildcard capabilities or role groups?