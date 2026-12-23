# Decisions

Each entry has: context, options considered, choice, cost, when to revisit.
An entry is added by the ticket that makes the decision real. The reasons are the owner's own words; an AI agent only corrects the English.

## Versions

**Context.** The app is built on two machines, in Docker and in CI. On 23 December 2026 npm's `latest` was already Prisma 8.0.1 and TypeScript 7.1.2, so an install without an exact version would not give the versions in the plan.

**Options considered.** Prisma 7.10 or Prisma 8.0. Exact versions, or tags and ranges that move by themselves (`latest`, `17-alpine`, `^7.10.1`).

**Choice.** Prisma 7.10.1, and an exact version for everything:

| Part | Version |
| --- | --- |
| Node | 24.22.2 (`.nvmrc`) |
| Angular / TypeScript | 22.3 / 6.0 |
| NestJS | 12.7 |
| Prisma | 7.10.1 |
| k3d | 5.9.0 |
| Keycloak image | `quay.io/keycloak/keycloak:26.8.4` |
| PostgreSQL image | `postgres:17.12-alpine` |
| Node image | `node:24.22.2-trixie-slim` |
| Gateway image | `caddy:2.11.9-alpine` |
| Mail catcher image | `axllent/mailpit:v1.35.1` |
| Web server image | `nginxinc/nginx-unprivileged:1.30.6-alpine` |
| Browser test image | `mcr.microsoft.com/playwright:v1.66.1-noble` |

**Why, in the owner's words** (translated from Arabic):
> I chose version 7 because version 8 is only a few days old and is not a fully supported version yet. We pin the version so that the project does not break without any change from us, because every update has its own cost.

"Version 7" is Prisma.

**Cost.** Fixes, security fixes included, do not arrive by themselves. Each upgrade is its own ticket.

**When to revisit.** In an upgrade ticket, never as a side effect of another ticket.

## Architecture

## Frontend

## Database

## Identity and access

## Configuration

## Deployment

## Testing
