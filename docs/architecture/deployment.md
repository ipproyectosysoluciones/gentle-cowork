---
title: Deployment
owner: gentle-cowork-team
sources:
  - .github/workflows/
  - package.json
  - scripts/
  - docker/
verified: 6c2f540
status: current
---

# Deployment

gentle-cowork is a **Pi/gentle-shell extension** — it has no independent production deployment. The "deployment" is loading the extension into a Pi session. Multi-node adds a Master/Worker session pair.

```mermaid
flowchart TB
    dev["Developer"] -->|"git clone, pnpm install"| local["Local dev machine"]
    local -->|"npx tsc --noEmit && npx vitest run"| ci["CI (GitHub Actions)"]
    ci -->|"GREEN: typecheck + 307 tests"| release["release-please (Conventional Commits)"]
    release -->|"Automated version bump + CHANGELOG"| npm["npm publish (gentle-cowork)"]
    
    subgraph local_modes["Local usage modes"]
        single["Single-node<br/>pi -e ./src/gentle-cowork.ts"]
        multi_local["Multi-node local<br/>Terminal 1: npm run dogfood:master<br/>Terminal 2: npm run dogfood:worker"]
        multi_native["Multi-node native<br/>npm run dogfood:run (bash_background)"]
    end
    
    subgraph remote_mode["Remote (Phase 5 — in progress)"]
        vps["VPS (Docker)"]
        provision["npm run worker:remote<br/>Provisions VPS, SSH tunnel"]
        worker_remote["Worker container<br/>--restart unless-stopped"]
    end
    
    local --> single
    local --> multi_local
    local --> multi_native
    local -.->|"Future"| provision
    provision --> vps
    vps --> worker_remote
```

| Environment | How to run | Where it runs | Data |
|---|---|---|---|
| **Local single-node** | `pi -e ./src/gentle-cowork.ts` | Developer machine | `.gentle-cowork/blackboard.json` (local) |
| **Local multi-node (two terminals)** | `npm run dogfood:master -- --shared-dir /tmp/x`<br/>`npm run dogfood:worker -- --shared-dir /tmp/x` | Developer machine (2 Pi sessions) | Shared `/tmp/x/blackboard.json` |
| **Local multi-node (native bg jobs)** | `npm run dogfood:run` | Developer machine (Pi background jobs) | Shared temp dir blackboard |
| **Remote worker (Phase 5)** | `npm run worker:remote -- --host <vps> --user <user> --token <token> --env OPENAI_API_KEY=...` | VPS (Docker container) + local master | VPS: `/etc/gentle-cowork/worker.env` (0600) |
| **CI** | `npx tsc --noEmit && npx vitest run` | GitHub Actions (ubuntu-latest) | Synthetic test data |
| **Release** | `release-please` (automated from Conventional Commits) | GitHub → npm | Published package |

## Deploy flow (Release)

1. **Developer pushes** to `dev` branch (feature branches cut from `dev`, PRs target `dev`)
2. **CI runs** (`.github/workflows/ci.yml`): `npx tsc --noEmit` + `npx vitest run` — must be GREEN
3. **PR merged** to `dev` → `release-please` creates release PR (`dev` → `main`)
4. **Release PR merged** → `release-please` publishes to npm, tags version, updates `CHANGELOG.md`
5. **Developer updates** local copy: `pnpm install` gets new version

## Multi-node local dogfood (Phase 5)

```bash
# Option 1: Two terminals (explicit control)
# Terminal 1 - Master
npm run dogfood:master -- --shared-dir /tmp/cowork-shared

# Terminal 2 - Worker  
npm run dogfood:worker -- --shared-dir /tmp/cowork-shared

# Option 2: Single command (native background jobs)
npm run dogfood:run -- --timeout 300
```

Both options:
- Share blackboard at `--shared-dir`
- Master orchestrates, worker executes
- WS transport on port 4318 (bound to 127.0.0.1)
- mTLS with `ca.pem`

## Remote worker provisioning (Phase 5 — in progress)

```bash
npm run worker:remote -- \
  --host <vps-ip> \
  --user <vps-user> \
  [--key <ssh-key-path>] \
  --token <allowlist-token> \
  --env OPENAI_API_KEY=... \
  --expected-node <worker-node-id>
```

Launcher (`scripts/launch-remote-worker.ts`):
1. SSH to VPS, install Docker if needed
2. Write `/etc/gentle-cowork/worker.env` (mode 0600) with env vars
3. Start worker container: `docker run --restart unless-stopped ...`
4. Open SSH reverse tunnel to master's WS port (4318)
5. Verify worker registration on blackboard

## Open questions

- Should there be a `docker-compose.yml` for local multi-node to simplify the two-terminal approach?
- Is the remote worker provisioning idempotent (re-running safe)?
- Should the Admin API (port 4319) be exposed for remote management?