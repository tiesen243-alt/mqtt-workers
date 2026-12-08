# AGENTS.md

## Project

Cloudflare-native MQTT 3.1.1 over WebSocket starter. Treat the broker as an early scaffold, not a production-ready MQTT service. Keep documentation and API claims aligned with implemented behavior.

## Structure

```text
src/
├── index.ts                         # Worker entrypoint and top-level route dispatch
├── api/
│   ├── contract.ts                  # Effect HTTP API schemas, endpoints and groups
│   ├── authentication.ts            # Provisioning bearer middleware and auth context
│   └── http.ts                      # HTTP API handlers and layer composition
├── application/
│   └── devices/
│       └── provision-device.ts      # Device provisioning use case
├── broker/
│   ├── broker.do.ts                 # Tenant-scoped Durable Object and WebSocket lifecycle
│   └── mqtt/
│       ├── codec.ts                 # MQTT packet encoding and decoding
│       └── codec.test.ts            # Codec tests
├── database/
│   ├── database.ts                  # D1 / Drizzle Effect service
│   ├── repositories/                # Persistence services
│   └── schema/                       # Drizzle SQLite schema
└── shared/
    └── crypto.ts                    # Small platform-crypto helpers

drizzle/                              # Generated SQL migrations
cloudflare.config.ts                  # Worker, Durable Object and binding configuration
drizzle.config.ts                     # Drizzle Kit configuration
vite.config.ts                        # Vite+ and Cloudflare plugin
tsconfig.json                         # Strict TypeScript and @/* path mapping
```

Keep protocol parsing in `broker/mqtt`, WebSocket/session lifecycle in `broker/broker.do.ts`, HTTP transport concerns in `api`, and application orchestration in use cases.

## Runtime and system design

- `src/index.ts` is the only Worker entrypoint. It dispatches `/api/*` to the Effect HTTP API and `/mqtt/:tenantId` to the tenant's `BrokerDO`.
- A tenant maps to a Durable Object ID derived from `tenant:${tenantId}`. Keep tenant scoping at this boundary; do not route different tenants to the same object.
- `BrokerDO` owns the WebSocket lifecycle and MQTT connection state. Use Cloudflare Durable Object APIs and WebSocket hibernation rather than introducing a separate server runtime.
- MQTT framing and field parsing belong in the codec. Validate untrusted packet lengths, flags, fields and protocol state before acting on them.
- HTTP contracts are defined with Effect HTTP API. Reusable authentication belongs in middleware; handlers should contain application orchestration, not duplicate credential checks.
- Use Effect services as application dependencies. Keep Drizzle queries out of HTTP handlers and broker transport code. The current provisioning use case accesses the `Database` service directly; for new persistence-heavy use cases, prefer a focused repository service so application logic does not depend on Drizzle schema/query details.
- D1 is SQLite. Keep schema definitions in `src/database/schema` and migrations in `drizzle/`. Do not introduce PostgreSQL-specific types or drivers.
- Cloudflare bindings are declared in `cloudflare.config.ts`. Generate their types with `cf workers types` and import runtime bindings from `cloudflare:workers`.

## Effect v4 conventions

Use Effect v4 only. Do not copy Effect v3 examples or reintroduce `*Live` exports.

Import Effect modules by namespace from their module paths; do not import symbols from the package root:

```ts
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
```

Define service requirements and their implementation together with `Context.Service`. Put the implementation in `make` and expose the layer on the class:

```ts
export class ExampleUseCase extends Context.Service<
  ExampleUseCase,
  { readonly execute: () => Effect.Effect<Result, ExampleError> }
>()("application/ExampleUseCase", {
  make: Effect.gen(function* () {
    const dependency = yield* Dependency;

    return {
      execute: Effect.fn(function* () {
        return yield* dependency.run();
      })
    };
  })
}) {
  public static readonly layer = Layer.effect(this, this.make);
}
```

- Name the layer `layer`; do not export a separate `ExampleUseCaseLive`.
- Put dependencies in the service's Effect environment and compose them with `Layer.provide`.
- Keep service construction lazy and effectful. Do not perform asynchronous work at module import time.
- For Effect HTTP API middleware, expose its implementation as a static `layer` on the middleware class. The middleware supplies its declared context to the protected request effect; do not add redundant auth lookups to endpoint handlers.
- Prefer `Effect.gen` for dependency acquisition and `Effect.fn` for reusable effectful operations.
- Use explicit service error and environment types where they clarify public contracts. Avoid `any` and broad type assertions.

## TypeScript and platform conventions

- Use the `@/*` alias for imports from `src/*`.
- The alias mapping lives in `tsconfig.json`; Vite+ resolves it through `resolve.tsconfigPaths: true` in `vite.config.ts`. Do not add a second manual alias mapping or change this setup casually.
- Do not add `compilerOptions.baseUrl`; it is unnecessary here.
- Use generated Cloudflare types. Do not hand-write an `Env` interface or edit generated `.cloudflare/types` files.
- Prefer platform Web APIs and Cloudflare runtime APIs over Node-only APIs unless the Worker compatibility configuration explicitly supports them.

## Commands

Use Bun through Vite+ for package and project tasks, and the Cloudflare `cf` CLI for Worker operations. Do not substitute Wrangler.

```sh
vp install
vp check
vp test
vp run typecheck
vp run build
vp run dev
vp run db:generate
```

Run focused checks while iterating and the relevant full checks before reporting completion. Do not claim a check passed unless it was run and its result inspected. Do not deploy unless explicitly requested.

## Change boundaries

- Read the relevant implementation, schema, config and tests before editing.
- Make the smallest coherent change; avoid unrelated dependency, alias, generated-file or configuration changes.
- Add tests for protocol parsing, authentication, persistence and tenant-isolation behavior.
- Never commit secrets, `.dev.vars`, `.env`, credentials or private Cloudflare resource identifiers.
- Do not describe placeholder CONNECT handling as authentication, or claim QoS, routing, ACL, retained-message, offline-session or MQTT conformance guarantees that are not implemented.
