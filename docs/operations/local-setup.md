---
title: Local setup
owner: gentle-cowork-team
sources:
  - package.json
  - README.md
  - .github/workflows/validate-conventional-commits.yml
  - scripts/
  - docker/
verified: 6c2f540
status: current
---

# Running it locally

Target: from a fresh clone to a working extension in a Pi session in under 15 minutes.

## Prerequisites

| Tool | Version | Source |
|---|---|---|
| **Node.js** | ≥ 24 (ESM) | `package.json:engines.node` |
| **pnpm** | ≥ 11 (or npm) | `package.json:packageManager` |
| **Pi / gentle-shell** | ≥ 1.5.0 | `package.json:peerDependencies` |
| **Git** | Any recent | — |
| **Docker** | For remote worker / multi-node container | `docker/` |

```bash
# Verify prerequisites
node --version    # ≥ v24
pnpm --version    # ≥ 11
pi --version      # ≥ 1.5.0
```

## Steps

```bash
# 1. Clone and install dependencies
git clone https://github.com/ipproyectosysoluciones/gentle-cowork.git
cd gentle-cowork
pnpm install          # or: npm install

# 2. Configure API keys / models (choose yours)
cp .env.example .env  # then edit .env with your keys
# OPENAI_API_KEY=sk-...
# ANTHROPIC_API_KEY=sk-ant-...
# NVIDIA_API_KEY=nvapi-...
# OLLAMA_BASE_URL=http://localhost:11434

# 3. Mandatory verification — both gates must be GREEN
npx tsc --noEmit      # Strict TypeScript, zero errors
npx vitest run        # 307 tests pass

# 4. Load into your Pi session
pi -e ./src/gentle-cowork.ts

# 5. Verify extension loaded
/cowork
# Should print: "[gentle-cowork] Ready. No active contracts. Delegation triggers are being watched."
```

## Verify

| Check | Command | Expected |
|---|---|---|
| TypeScript compiles | `npx tsc --noEmit` | Exit code 0, no errors |
| Tests pass | `npx vitest run` | 307 passed, 3 todo |
| Extension loads | `pi -e ./src/gentle-cowork.ts` | No error, shows Pi prompt |
| Commands registered | `/cowork` in Pi session | Status message |
| Verification test | `/cowork-verify` in Pi session | Spawns verifier, logs verdict |
| Chain test | `/cowork-chain` in Pi session | Runs planner→implementer→verifier |

## Common problems

| Symptom | Fix |
|---|---|
| `pi: command not found` | Install Pi: `npm i -g @earendil-works/pi-coding-agent` or use `npx pi` |
| `tsc --noEmit` fails | Check TypeScript version (`npx tsc --version`), ensure Node ≥ 24 |
| `vitest run` fails | Some tests are environment-dependent (npm/network, keyring). Run on clean checkout of `main` to confirm |
| `/cowork` not recognized | Extension not loaded; check `pi -e ./src/gentle-cowork.ts` output |
| `ca.pem` missing | Generated automatically on first WS server start (`src/zero-trust/server.ts`) |
| Worker can't connect (multi-node) | Verify `TEST_PORT` env var, `ca.pem` exists, port 4318/4322 not in use |
| `permission denied` on `worker.env` | Remote provisioning sets mode 0600; ensure SSH user owns the file |
| Subagent spawn timeout | Increase `READINESS_ATTEMPTS`/`READINESS_DELAY_MS` in `src/subagent.ts` |

## Multi-node local (Phase 5)

```bash
# Option 1: Two terminals (explicit)
# Terminal 1 - Master
npm run dogfood:master -- --shared-dir /tmp/cowork-shared

# Terminal 2 - Worker
npm run dogfood:worker -- --shared-dir /tmp/cowork-shared

# Option 2: Single command (native Pi background jobs)
npm run dogfood:run -- --timeout 300
```

## Permanent installation (optional)

```bash
# Copy extension to agent extensions folder
cp src/gentle-cowork.ts ~/.pi/agent/extensions/gentle-cowork.ts

# Now loads automatically in every Pi session
pi
/cowork
```

## Open questions

- Should there be a `devcontainer.json` for VS Code / GitHub Codespaces?
- Is there a need for a `justfile` / `Makefile` to simplify common commands?