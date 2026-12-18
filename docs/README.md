---
title: gentle-cowork — documentation
owner: gentle-cowork-team
sources:
  - src/
  - package.json
  - README.md
  - ROADMAP.md
  - AGENTS.md
verified: 6c2f540
status: current
---

# gentle-cowork — documentation

**gentle-cowork** is a multi-role orchestration extension for Pi / gentle-shell that turns Organic Driven Development (ODD) delegation decisions into a structured, verified, multi-role workflow. It provides three specialized roles (planner, implementer, verifier) operating on a shared blackboard with file locking, cryptographic lease fencing, and version-counter conflict resolution.

## Start here

- [Run it locally](operations/local-setup.md)
- [Glossary](glossary.md)
- [System context](architecture/c4-context.md) → [Containers](architecture/c4-containers.md)

## Features

| Feature | What it does |
|---|---|
| [blackboard](features/blackboard/README.md) | Shared orchestration state with atomic JSON persistence, file locking, lease fencing, and version counters |
| [orchestrator](features/orchestrator/README.md) | Master-worker orchestration chain (planner → implementer → verifier) with retry logic |
| [roles](features/roles/README.md) | Three specialized subagent roles: cowork-planner (read-only), cowork-implementer (scoped write), cowork-verifier (read + tests) |
| [verifier](features/verifier/README.md) | Native gentle-shell review integration for ODD spec verification (S1/S2) via review-readability + review-reliability lenses |
| [zero-trust](features/zero-trust/README.md) | Multi-node transport security: mTLS, message size limits, JSON depth limits, rate limiting, audit logging |
| [dogfood](features/dogfood/README.md) | Native Pi background job dogfooding for master/worker multi-node validation |

## Decisions

| ADR | Status | Decision |
|---|---|---|
| [0001](adr/0001-gentle-cowork-as-domain-layer.md) | accepted | gentle-cowork is a domain layer built on native gentle-pi 4.7 platform primitives |

## Operations and security

[Deploy and rollback](operations/deploy-and-rollback.md) · [Config](operations/config.md) · [Errors](operations/errors.md) · [Runbooks](operations/runbooks/) · [Auth](security/auth.md) · [Threat model](security/threat-model.md) · [NFRs](architecture/nfr.md)

## Keeping this current

Every document lists the code it describes (`sources`) and the commit it was last checked at (`verified`). Run `/skill:architecture-docs check` to see what changed since, and `/skill:architecture-docs update` to bring it up to date.