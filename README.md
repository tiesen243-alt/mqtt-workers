# mqtt-workers

Cloudflare-native MQTT 3.1.1 over WebSocket starter.

## Stack

- Cloudflare Workers for the HTTP gateway and API.
- Durable Objects with Hibernatable WebSockets for broker connections.
- D1 for tenant/device metadata and credential hashes.
- KV for tenant-level configuration/cache.
- Durable Object SQLite for broker-local session state.
- Effect v4 and Drizzle ORM v1 RC for application services and D1 access.
- Vite+ (`vp`) with Bun as the package manager.
- Cloudflare `cf` CLI for local development and deployment.

## Implementation status

This repository is an early scaffold, **not a production-ready MQTT broker**. It contains the Worker entrypoint, Durable Object WebSocket endpoint, MQTT packet codec, D1 schema/repository, device provisioning API and CI workflow. MQTT authentication, topic authorization, publish/subscribe routing, QoS 1/2 delivery, retained-message replay, offline queues, Last Will, keepalive handling and protocol conformance tests remain to be implemented.

Do not expose this service to production devices until those features and security controls are complete.

## Toolchain: Vite+ and Bun

Install Vite+:

```sh
curl -fsSL https://vite.plus | bash
```

Install dependencies and generate `bun.lock`:

```sh
vp install
```

Commit `bun.lock` after installation. Useful commands:

```sh
vp install
vp add <package>
vp add -D <package>
vp remove <package>
vp check
vp test
vp run typecheck
vp run dev
vp run build
vp run deploy
vp run db:generate
```

### Runtime note

Bun is the package manager. The Cloudflare `cf` config loader requires Node.js 22.18 or newer, so use the pinned Node runtime from `.node-version` when running `cf` commands.

## Cloudflare setup

1. Install and authenticate the Cloudflare CLI: `bun add -g cf`, then `cf auth login`.
2. Create a D1 database and KV namespace.
3. Replace `REPLACE_WITH_KV_NAMESPACE_ID` in `cloudflare.config.ts`.
4. Replace `REPLACE_WITH_D1_DATABASE_ID` in the migration scripts in `package.json`.
5. Set `PROVISIONING_API_KEY` in `.dev.vars` locally and as a Worker secret remotely.
6. Apply the D1 migration, then run `vp run dev`.

The current API exposes `GET /api/health` and a protected `POST /api/devices` endpoint. Create a tenant row before provisioning devices.

## Security notes

Never commit `.dev.vars`, `.env`, Cloudflare tokens or provisioning secrets. Add authentication, topic ACLs, rate limits, connection limits, credential rotation and MQTT conformance tests before production.
