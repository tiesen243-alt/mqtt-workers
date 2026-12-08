# AGENTS.md

## Project

Cloudflare-native MQTT 3.1.1 over WebSocket platform. Runtime: Cloudflare Workers and tenant-scoped Durable Objects. Management API: Effect v4 HTTP API. Persistence: D1/SQLite and Drizzle.

Treat the MQTT broker as an early scaffold. Do not claim production-ready authentication, routing, QoS, sessions, or delivery guarantees unless implemented and tested.

## Project structure

```text
src/
├── index.ts                         # Worker entrypoint and request dispatch
├── api/
│   ├── contract.ts                  # Effect HTTP API schemas, endpoints and groups
│   ├── authentication.ts            # Provisioning auth middleware and auth context
│   └── http.ts                      # HTTP handlers and layer composition
├── application/
│   └── devices/
│       └── provision-device.ts      # Device provisioning use case
├── broker/
│   ├── broker.do.ts                 # Tenant BrokerDO and WebSocket lifecycle
│   └── mqtt/
│       ├── codec.ts                 # MQTT packet encoding/decoding
│       └── codec.test.ts            # Codec tests
├── database/
│   ├── database.ts                  # D1 / Drizzle service
│   ├── repositories/                # Persistence services
│   └── schema/                      # Drizzle SQLite schema
└── shared/
    └── crypto.ts                    # Shared cryptographic helpers

drizzle/                              # Generated SQL migrations
cloudflare.config.ts                  # Worker, Durable Object and bindings
drizzle.config.ts                     # Drizzle Kit configuration
vite.config.ts                        # Vite+ / Cloudflare plugin
tsconfig.json                         # TypeScript and @/* alias
```

Responsibilities:
- `api`: HTTP contracts, middleware, handlers, and transport composition.
- `application`: use cases and application workflows.
- `broker`: MQTT codec, WebSocket lifecycle, and tenant broker behavior.
- `database`: D1 access, Drizzle schema, migrations, and repository implementations.
- `shared`: small reusable cross-cutting primitives.

Keep protocol parsing out of the Worker entrypoint. Keep HTTP transport concerns out of use cases. Keep Drizzle queries out of API handlers and Durable Object transport code.

## System design

### Worker routing

`src/index.ts` is the single Worker entrypoint:
- `/api/*` is dispatched to the Effect HTTP API handler.
- `/mqtt/:tenantId` requires a WebSocket upgrade and is forwarded to the tenant's `BrokerDO`.
- The Durable Object ID is derived from `tenant:<tenantId>`, giving each tenant a stable broker instance.
- Unknown paths return 404.

Do not add MQTT packet handling or business rules to this router.

### MQTT broker

- `BrokerDO` owns the WebSocket lifecycle and connection state for one tenant.
- Use Durable Object WebSocket APIs and hibernation-compatible event handlers.
- Use WebSocket attachments for connection metadata that must survive hibernation.
- Keep packet encoding/decoding pure and isolated in `broker/mqtt/codec.ts`.
- Validate packet type, flags, lengths, protocol version, and connection state before processing client input.
- Never trust tenant IDs, client IDs, topic names, or packet contents supplied by clients.

Current behavior is limited to WebSocket acceptance, basic CONNECT parsing/CONNACK, PINGREQ/PINGRESP, and DISCONNECT. CONNECT currently marks a client authenticated without validating credentials. This is placeholder behavior, not authentication.

### Management API

- Declare request and response schemas with Effect Schema in `api/contract.ts`.
- Define routes with `HttpApiEndpoint` and group them with `HttpApiGroup`.
- Implement handlers in `api/http.ts` using `HttpApiBuilder`.
- Put cross-cutting authentication in reusable HTTP API middleware.
- Keep handlers thin: call an application use case and return its result.
- Do not duplicate middleware credential checks inside endpoint handlers.

### Persistence and tenancy

- D1 is SQLite and stores tenant/device metadata and credential hashes.
- Drizzle schemas live in `database/schema`; generated migrations live in `drizzle/`.
- Durable Object SQLite is configured for broker-local persistent state. Do not use it as a substitute for D1's tenant/device metadata.
- KV is configured for future cache/config use; it is not currently part of the active request flow.
- Prefer repository services as the boundary between application use cases and Drizzle. The current provisioning use case still accesses the Database service directly; avoid extending that coupling in new use cases.

## Effect v4 conventions

Use Effect v4 only. Do not copy Effect v3 APIs, service patterns, or `*Live` exports.

### Imports

Use namespace imports from individual module paths. Do not import Effect symbols from the package root or use named imports from `effect/http-api`.

```ts
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as HttpApi from "effect/http-api/HttpApi";
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint";
import * as HttpApiGroup from "effect/http-api/HttpApiGroup";
```

### Services and layers

Put a service implementation in the `make` option of `Context.Service`, then expose the layer as a static class member.

```ts
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export class ExampleService extends Context.Service<
  ExampleService,
  { readonly execute: (input: string) => Effect.Effect<void> }
>()("application/ExampleService", {
  make: Effect.gen(function* () {
    const dependency = yield* Dependency;

    return {
      execute: (input: string) => dependency.run(input)
    };
  })
}) {
  public static readonly layer = Layer.effect(this, this.make);
}
```

Rules:
- Use `static readonly layer`; do not export a parallel `ExampleServiceLive`.
- Acquire dependencies inside `make` and compose them with `Layer.provide`.
- Keep service construction effectful and lazy; do not perform I/O at module import time.
- HTTP API middleware is a specialized service. Implement its middleware value with the middleware service API and expose a static `layer`; do not force it into the ordinary service shape.
- Use `Effect.gen` for dependency acquisition/sequencing and `Effect.fn` for reusable effectful functions.
- Model expected failures in the Effect error channel. Do not hide recoverable failures with `Effect.orDie`, broad catches, `any`, or unsafe casts.

### HTTP API conventions

- Keep schemas and endpoint declarations in `api/contract.ts`.
- Keep handler and layer composition in `api/http.ts`.
- Apply authentication through `.middleware(Authentication)` on protected endpoints.
- Middleware must provide the declared authenticated context before the protected handler runs.
- Do not add redundant `yield* Authenticated` checks in a handler when middleware already enforces the requirement.

## TypeScript and Cloudflare

- Use strict TypeScript and preserve the existing `@/*` alias.
- The alias mapping is in `tsconfig.json`; Vite+ resolves it through `resolve.tsconfigPaths: true`. Do not add a second alias configuration or change this setup casually.
- Import runtime bindings from `cloudflare:workers`, e.g. `import { env } from "cloudflare:workers"`.
- Generate binding types with `cf workers types`. Never hand-write an `Env` interface or edit generated `.cloudflare/types`.
- Use the Cloudflare `cf` CLI, not Wrangler.
- Use SQLite-compatible Drizzle types and SQL. Do not introduce PostgreSQL drivers or schema types.
- Prefer Web APIs and Cloudflare runtime APIs over Node-only APIs.

## Security invariants

- Never commit secrets, `.dev.vars`, populated `.env` files, or credentials.
- Never log bearer tokens, API keys, device secrets, or raw credentials.
- Store device credential hashes, not plaintext secrets. Return a newly generated secret only from provisioning.
- Do not treat the current placeholder CONNECT flow as authenticated.
- Enforce tenant ownership and topic permissions server-side; tenant-based Durable Object routing is not authorization.
- Apply packet-size, connection, and resource limits before production use.

## Change discipline

1. Read the relevant implementation, schema, config, and tests before editing.
2. Make the smallest coherent change; avoid unrelated alias, config, dependency, and generated-file edits.
3. Add tests for protocol parsing, authentication, persistence, and tenant isolation.
4. Keep docs aligned with implemented behavior and label planned capabilities clearly.
5. Run relevant checks and report only commands that were actually executed. Do not deploy unless explicitly requested.
