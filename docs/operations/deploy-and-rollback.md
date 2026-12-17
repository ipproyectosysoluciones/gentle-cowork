---
title: Deploy and rollback
owner: gentle-cowork-team
sources:
  - .github/workflows/
  - package.json
  - scripts/
  - docker/
verified: 6c2f540
status: current
---

# Deploy and rollback

gentle-cowork is a **Pi/gentle-shell extension** — there is no traditional production deployment. "Deploy" means releasing a new npm version and developers updating their local copy. "Rollback" means reverting to a previous npm version.

## Deploy (Release)

Releases are **automated** via `release-please` from Conventional Commits.

### Release flow

```mermaid
flowchart LR
    dev["Developer pushes<br/>to dev branch"] --> ci["CI: typecheck + tests<br/>(.github/workflows/ci.yml)"]
    ci -->|"GREEN"| merge["PR merged<br/>to dev"]
    merge --> rp["release-please<br/>creates release PR<br/>(dev → main)"]
    rp --> release["Release PR merged"]
    release --> publish["release-please publishes<br/>to npm, tags version"]
    publish --> changelog["CHANGELOG.md updated"]
    changelog --> done["Developer runs<br/>pnpm install"]
```

### Release triggers

| Commit type | Version bump | Example |
|---|---|---|
| `feat:` | Minor | `feat(blackboard): add lease renewal` |
| `fix:` | Patch | `fix(verifier): handle empty verdict` |
| `feat!:` / `BREAKING CHANGE:` | Major | `feat!(api): change TaskContract shape` |
| `docs:`, `chore:`, `refactor:`, `test:` | None | — |

### Manual release (if needed)

```bash
# Only if automated release fails
npm version patch|minor|major  # Updates package.json, creates git tag
git push --follow-tags
npm publish
# release-please will reconcile on next run
```

### Verify after release

```bash
# In a fresh directory
npx @earendil-works/pi-coding-agent@latest -e ./src/gentle-cowork.ts
# Or install globally and test
npm i -g gentle-cowork@latest
pi -e ~/.pi/agent/extensions/gentle-cowork.ts
/cowork
```

## Rollback

### Option 1: Revert release commit (preferred)

```bash
# Find the release commit
git log --oneline -10

# Revert the release commit (preserves history)
git revert <release-commit-sha>
git push

# release-please will create a new release PR with the reverted version
```

### Option 2: Publish previous version manually

```bash
# List published versions
npm view gentle-cowork versions --json

# Publish a previous version as "latest" (unpublishes current latest)
# WARNING: npm discourages unpublish; prefer Option 1
npm publish gentle-cowork@<previous-version> --tag latest
```

### Option 3: Developer pins version locally

```bash
# In project using gentle-cowork
pnpm add gentle-cowork@<known-good-version>
# Or in package.json
"gentle-cowork": "<known-good-version>"
```

## Multi-node rollback (Phase 5)

If a remote worker misbehaves after a master update:

```bash
# 1. Stop the worker container on VPS
ssh <vps-user>@<vps-host> "docker stop gentle-cowork-worker"

# 2. Revert master to previous version locally
git checkout <previous-tag> -- src/gentle-cowork.ts

# 3. Restart master Pi session
pi -e ./src/gentle-cowork.ts

# 4. Re-provision worker with matching version
npm run worker:remote -- --host <vps-host> --user <vps-user> --token <token> --env OPENAI_API_KEY=...
```

## Database / state rollback

gentle-cowork has **no database**. State is in:

| State | Location | Rollback |
|---|---|---|
| Blackboard contracts | `.gentle-cowork/blackboard.json` | Restore from backup / `git checkout` if tracked |
| Allowlist | `allowlist.json` | Restore from backup |
| Herdr sessions | `~/.herdr/sessions/` | Delete unwanted session files |
| Worker env | `/etc/gentle-cowork/worker.env` | Re-provision with `worker:remote` |

```bash
# Backup blackboard before risky operation
cp .gentle-cowork/blackboard.json .gentle-cowork/blackboard.json.bak

# Restore if needed
cp .gentle-cowork/blackboard.json.bak .gentle-cowork/blackboard.json
```

## CI/CD Workflows

| Workflow | File | Triggers | Gates |
|---|---|---|---|
| CI | `.github/workflows/ci.yml` | Push, PR | `tsc --noEmit`, `vitest run` |
| CodeQL | `.github/workflows/codeql.yml` | Push, schedule | Security scanning |
| PR Agent | `.github/workflows/pr-agent-nvidia.yml` | PR opened/updated | Nemotron-3-Ultra review |
| Release | `.github/workflows/release-please.yml` | Merge to main | Conventional Commits → version bump |

All workflows must be **GREEN** before merge. `enforce_admins: false` — admin can bypass but agents cannot.

## Open questions

- Should there be a staging environment (separate npm tag like `next`) for pre-release testing?
- Is there a need for automated rollback on health check failure (not applicable without a server)?
- Should the blackboard be versioned with the code (git-tracked) for easier rollback?