# AGENTS.md

## Project overview

This repository is an early-stage Cloudflare-native MQTT 3.1.1 over WebSocket starter. It is a scaffold, not a production-ready MQTT broker. Preserve that distinction in code, documentation, tests, and reviews.

## Toolchain

- Use Bun for package management and Vite+ (`vp`) for project tasks.
- Use the Cloudflare `cf` CLI for local development, type generation, builds, migrations, and deployment. Do not introduce Wrangler commands or configuration unless the maintainer explicitly asks.
- The Cloudflare config loader requires Node.js >=22.18.0. Follow `.node-version`.
- Install dependencies with `vp install`; commit the generated `bun.lock` when dependency state changes.
- Prefer existing pinned versions. Do not casually upgrade Effect, Drizzle, Vite+, the Cloudflare plugin, or `cf`.

## Important commands

```sh
vp install
vp run typecheck
vp check
vp test
vp run build
vp run dev
vp run db:generate
```

- `vp run typecheck` generates Cloudflare binding declarations with `cf workers types`, then runs `vp check --no-fmt`. Do not add `--no-lint`: Vite+ runs the configured type-aware checks through its lint/check pipeline, and disabling lint also disables type checking.
- `vp check` runs the configured format, lint, and type-check pipeline.
- Run the narrowest relevant checks while iterating, then run the full applicable checks before reporting completion.
- Do not claim a command, test, build, or deployment succeeded unless it was actually run and its result inspected.
- Do not deploy as part of ordinary implementation or validation unless explicitly requested.

## Architecture and conventions

- Keep the Worker entrypoint in `src/index.ts`; route `/api/*` to the Effect HTTP API and MQTT WebSocket traffic to the Durable Object.
- Use Effect v4 APIs and imports from the current `effect`, `effect/http`, and `effect/http-api` packages. Do not copy examples from Effect v3 or older APIs. Check installed package types/docs when an API is uncertain.
- Define HTTP contracts with `HttpApi` / `HttpApiGroup` / `HttpApiEndpoint`, implement handlers with `HttpApiBuilder`, and use Effect layers for dependencies.
- Authentication and other cross-cutting request concerns belong in reusable Effect HTTP API middleware, not duplicated inline in route handlers.
- Keep application use cases independent of Cloudflare and Drizzle implementation details. Put persistence behind repositories/ports.
- Use Drizzle schema and migrations for D1. D1 is SQLite; do not add PostgreSQL-specific column types, drivers, SQL, or assumptions.
- Keep MQTT protocol parsing/encoding isolated under `src/broker/mqtt`. Validate packet lengths, flags, and protocol state before acting on client data.

## Cloudflare bindings and generated types

- Generate binding types with `cf workers types`; do not hand-maintain an `Env` interface or duplicate generated binding declarations.
- Import runtime bindings from `cloudflare:workers` (for example, `import { env } from "cloudflare:workers"`).
- Treat `.cloudflare/types` as generated output. Do not edit generated declarations manually.
- Durable Objects must use the current Cloudflare class/runtime APIs and the configured exports in `cloudflare.config.ts`.

## TypeScript and imports

- Use the `@/*` alias for imports from `src/*`. Declare the mapping once in `tsconfig.json` under `compilerOptions.paths` with a relative target such as `"./src/*"`.
- Enable `resolve.tsconfigPaths: true` in `vite.config.ts` so Vite+ resolves aliases from the TypeScript config. Do not duplicate the alias with a manual `resolve.alias` mapping.
- Do not add `compilerOptions.baseUrl`; it is unnecessary for this project and the Vite+ type-aware checker rejects it.
- Keep strict typing. Avoid `any`, broad type assertions, and handwritten platform interfaces; when a platform type is missing, regenerate types and investigate the source of the mismatch first.
- Prefer named exports and explicit return types at public boundaries where they improve clarity.

## Security

- Never commit secrets, `.dev.vars`, `.env`, API keys, credentials, or real Cloudflare resource identifiers that should remain private.
- Keep provisioning authentication centralized in middleware. Compare secrets safely and avoid logging credentials or tokens.
- Treat tenant IDs, device IDs, MQTT client IDs, topic names, and packet contents as untrusted input.
- Do not mark MQTT clients authenticated until real credential verification is implemented. The current broker's placeholder CONNECT behavior is not production authentication.
- Do not imply tenant isolation, topic ACLs, QoS guarantees, retained messages, offline delivery, or MQTT conformance until those capabilities exist and are tested.

## Current implementation limits

Before production use, the broker still needs real MQTT authentication and authorization, topic routing, QoS 1/2 delivery semantics, retained-message replay, offline queues, Last Will, keepalive handling, lifecycle/session handling, resource limits, and protocol conformance/integration tests. Keep README and API claims aligned with the actual implementation.

## Working style for coding agents

1. Read the relevant source, configuration, tests, and nearby documentation before editing.
2. Make the smallest coherent change; avoid unrelated refactors and dependency churn.
3. Add or update tests for behavior changes, especially authentication, protocol parsing, tenant isolation, and persistence.
4. Keep docs and examples synchronized with the implementation.
5. Review the final diff for accidental generated files, secrets, stale comments, and misleading claims.
6. In the final report, summarize changed files, list checks actually executed and their outcomes, and call out anything not verified.
