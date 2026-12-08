# AGENTS.md

## Project

Cloudflare-native MQTT 3.1.1 over WebSocket platform, built with Workers, Durable Objects, D1, Effect v4, and Drizzle.

Keep the implementation aligned with the architecture below. Do not introduce new layers, frameworks, abstractions, or dependencies without a concrete need.

## Project structure

```text
src/
├── index.ts                         # Worker entrypoint and request dispatch
├── api/
│   ├── contract.ts                  # Effect HTTP API schemas, endpoints, groups
│   ├── http.ts                      # HTTP API handlers and layer composition
│   └── authentication.ts            # Reusable API authentication middleware
├── application/
│   └── devices/
│       └── provision-device.ts      # Device provisioning use case
├── broker/
│   ├── broker.do.ts                 # Tenant-scoped MQTT WebSocket Durable Object
│   └── mqtt/
│       ├── codec.ts                 # MQTT packet encoding/decoding
│       └── codec.test.ts            # Codec tests
├── database/
│   ├── database.ts                  # D1 + Drizzle service
│   ├── repositories/                # Persistence adapters
│   └── schema/                      # SQLite/Drizzle schema
└── shared/
    └── crypto.ts                    # Shared cryptographic primitives

drizzle/                             # Generated SQL migrations
cloudflare.config.ts                 # Worker, Durable Object and binding config
drizzle.config.ts                    # Drizzle Kit config
```

Keep this separation:

- `api` describes and serves the HTTP interface. It must not contain persistence logic.
- `application` contains use cases and coordinates domain operations through services/repositories.
- `database` owns Drizzle schemas, D1 access, and repository implementations.
- `broker` owns WebSocket lifecycle, MQTT protocol handling, and broker-local state.
- `shared` contains small cross-cutting primitives, not application-specific business logic.

## System design

### Request routing

`src/index.ts` is the single Worker entrypoint:

1. `/api/*` is dispatched to the Effect HTTP API handler.
2. `/mqtt/:tenantId` requires a WebSocket upgrade and is forwarded to the tenant's `BrokerDO`.
3. The Durable Object ID is derived from `tenant:<tenantId>`, so connections for one tenant reach the same Durable Object instance.
4. Other paths return 404.

Do not put MQTT packet processing or business logic in the Worker entrypoint.

### Broker

- `BrokerDO` owns the WebSocket connections and in-memory/SQLite state for one tenant.
- Use the Durable Object WebSocket APIs and hibernation-compatible event handlers.
- Store connection metadata with WebSocket attachments when it must survive hibernation.
- Keep packet encoding/decoding pure and isolated in `broker/mqtt/codec.ts`.
- Validate packet type, flags, lengths, protocol version, and connection state before processing client input.
- Never trust tenant IDs, client IDs, topic names, or packet contents supplied by clients.

The current broker is a scaffold. CONNECT authentication, topic authorization/routing, subscriptions, QoS delivery, retained messages, offline queues, Last Will, and full session lifecycle must not be described as implemented until they exist and are tested.

### Persistence

- D1 is the source of truth for tenant/device metadata and credential hashes.
- Drizzle schemas use SQLite types and live under `database/schema`.
- Repository implementations live under `database/repositories`; application use cases depend on service contracts, not Drizzle queries.
- Durable Object SQLite is for broker-local state, not a replacement for tenant/device metadata in D1.
- KV is configured for cache/config use, but do not assume it is part of a request path until code actually uses it.
- Generate migrations from schema changes. Never edit generated migration history to hide an incompatible schema change.

### HTTP API

- Declare payloads and responses with Effect Schema in `api/contract.ts`.
- Define routes with `HttpApiEndpoint` and group them with `HttpApiGroup`.
- Implement handlers in `api/http.ts` using `HttpApiBuilder`.
- Put authentication and other cross-cutting request concerns in reusable HTTP API middleware.
- Keep handlers thin: decode validated input, call an application use case, and return its result.
- Do not duplicate credential checks inside individual handlers.

## Effect v4 conventions

Use Effect v4 only. Do not copy Effect v3 APIs, service patterns, or examples.

### Imports

Use namespace imports from individual module paths. Do not use named imports from the package root.

```ts
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as HttpApi from "effect/http-api/HttpApi";
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint";
import * as HttpApiGroup from "effect/http-api/HttpApiGroup";
```

Import each module from its own path. Avoid barrel imports such as `import { Effect, Layer } from "effect"` and `import { HttpApi } from "effect/http-api"`.

### Services and layers

Define application and infrastructure services with `Context.Service`. Put the implementation in the service's `make` option and expose its layer as a static class member.

```ts
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export class ExampleService extends Context.Service<ExampleService, {
  readonly execute: (input: string) => Effect.Effect<void>;
}>()("ExampleService", {
  make: Effect.gen(function* () {
    // Resolve dependencies here.
    return {
      execute: (input: string) => Effect.log(input)
    };
  })
}) {
  public static readonly layer = Layer.effect(this, this.make);
}
```

- Do not export parallel `*Live` values for services that follow this pattern.
- Compose dependencies with `Layer.provide` at the application composition boundary.
- Keep service construction in `make`; do not construct infrastructure dependencies at module import time.
- Use the actual service type and error channel. Do not widen errors to `any` or hide failures with unsafe casts.

HTTP API middleware is a specialized service. Implement it with the middleware service's `of` value and expose a static layer; do not force it into the ordinary `Context.Service` pattern if its API requires a different shape.

### Effects and errors

- Use `Effect.gen` or `Effect.fn` for workflows that need dependency access or sequencing.
- Keep pure transformations as ordinary functions.
- Represent expected failures in the Effect error channel with typed errors.
- Do not turn recoverable failures into defects with `Effect.orDie`.
- Do not catch and discard errors. Translate errors only at a boundary where the translation adds useful domain or HTTP meaning.
- Avoid redundant service lookups and duplicated authorization checks.

### Schemas and HTTP contracts

- Use Effect Schema for API payloads, responses, and typed errors.
- Keep transport contracts in `api/contract.ts`; do not import database table definitions into the API contract.
- Keep route names stable and group endpoints by capability.
- Authentication middleware must establish the authenticated principal/context before protected handlers execute.

## TypeScript and Cloudflare conventions

- Use strict TypeScript and preserve the existing `@/*` source alias.
- Do not edit `tsconfig.json`, Vite alias resolution, or generated Cloudflare types as part of an unrelated change.
- Import runtime bindings from `cloudflare:workers`, for example `import { env } from "cloudflare:workers"`.
- Generate binding types with `cf workers types`. Never add a handwritten `Env` interface or manually edit generated binding declarations.
- Use the Cloudflare `cf` CLI for project commands; do not introduce Wrangler configuration or commands.
- D1 is SQLite. Do not use PostgreSQL-specific schema types, drivers, or SQL.
- Keep Cloudflare-specific APIs at infrastructure/runtime boundaries.

## Security invariants

- Never commit secrets, tokens, `.dev.vars`, or populated environment files.
- Never log passwords, API keys, device secrets, bearer tokens, or raw credentials.
- Store device credential hashes, not plaintext credentials. Return a newly generated secret only at the provisioning boundary.
- Authenticate devices before accepting application MQTT traffic. The current placeholder CONNECT flow is not secure authentication.
- Enforce tenant ownership and device/topic permissions server-side; never trust a tenant identifier supplied in a packet or topic.
- Apply packet-size, connection, and resource limits before production exposure.

## Change discipline

1. Read the relevant implementation and tests before changing an abstraction.
2. Make the smallest coherent change and preserve the boundaries above.
3. Add tests for protocol parsing, authorization, tenant isolation, and persistence behavior.
4. Keep documentation aligned with the actual code; label planned capabilities as planned.
5. Run relevant checks and report only commands that were actually executed.
