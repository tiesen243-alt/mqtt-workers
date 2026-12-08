# mqtt-workers

A Cloudflare-native starter for an MQTT 3.1.1 broker over WebSocket, built around Workers and tenant-scoped Durable Objects.

> **Status:** early-stage scaffold. The HTTP provisioning API and basic MQTT WebSocket/packet handling exist, but the broker is not production-ready. In particular, MQTT CONNECT currently accepts clients without verifying credentials. Do not connect production devices.

## Architecture

```text
                         Cloudflare Worker
                                |
                    +-----------+-----------+
                    |                       |
                 /api/*                 /mqtt/:tenantId
                    |                       |
             Effect HTTP API          BrokerDO per tenant
                    |                       |
          Authentication middleware    WebSocket hibernation
                    |                       |
            Application use cases       MQTT packet codec
                    |
              Database services
                    |
                 D1 / SQLite

Cloudflare bindings: D1, KV, Durable Objects
```

The Worker entrypoint in `src/index.ts` dispatches HTTP API requests to the Effect router. MQTT WebSocket requests are forwarded to a Durable Object whose ID is derived from `tenant:${tenantId}`, giving each tenant a separate broker instance.

### Request flows

**Device provisioning**

1. `POST /api/devices` reaches the Effect HTTP API.
2. The API contract applies bearer authentication middleware.
3. The middleware compares the supplied credential with `PROVISIONING_API_KEY` and provides the authenticated context.
4. The handler invokes the `ProvisionDevice` use case.
5. The use case persists the device and credential hash through the D1 / Drizzle database service.

The tenant must already exist in the `tenants` table.

**MQTT connection**

1. A client connects to `/mqtt/:tenantId` with the WebSocket subprotocol `mqtt`.
2. The Worker forwards the request to that tenant's `BrokerDO`.
3. The Durable Object accepts the WebSocket and processes binary MQTT frames through the codec.

Current broker behavior is deliberately limited: it parses CONNECT and returns CONNACK, answers PINGREQ with PINGRESP, and handles DISCONNECT. CONNECT is currently marked authenticated without checking a device credential. Other packet types are not yet routed or delivered.

## Project structure

```text
src/
├── index.ts                         # Worker entrypoint and route dispatch
├── api/
│   ├── contract.ts                  # HTTP API schemas, endpoints and groups
│   ├── authentication.ts            # Provisioning bearer middleware
│   └── http.ts                      # HTTP handlers and Effect layer composition
├── application/
│   └── devices/
│       └── provision-device.ts      # Device provisioning use case
├── broker/
│   ├── broker.do.ts                 # Tenant-scoped Durable Object
│   └── mqtt/
│       ├── codec.ts                 # MQTT packet codec
│       └── codec.test.ts            # Codec tests
├── database/
│   ├── database.ts                  # D1 / Drizzle service
│   ├── repositories/                # Persistence adapters
│   └── schema/                      # Drizzle SQLite schema
└── shared/
    └── crypto.ts                    # Web Crypto helpers

drizzle/                              # SQL migrations
cloudflare.config.ts                  # Worker, DO and binding declarations
drizzle.config.ts                     # Drizzle Kit configuration
vite.config.ts                        # Vite+ and Cloudflare plugin
tsconfig.json                         # TypeScript settings and @/* alias
```

## API and connection endpoints

| Method / path | Purpose | Authentication |
|---|---|---|
| `GET /api/health` | Health response | None |
| `POST /api/devices` | Provision a device | Bearer `PROVISIONING_API_KEY` |
| `GET /mqtt/:tenantId` (WebSocket upgrade) | Connect to a tenant broker | MQTT authentication is not implemented |

Provisioning request body:

```json
{
  "tenantId": "tenant-id",
  "name": "sensor-01"
}
```

The response includes the generated device ID and secret. Treat the secret as a one-time credential: store it securely and do not log or expose it again.

## Effect v4 conventions

Use Effect v4 APIs and module-path namespace imports. Do not use Effect v3 patterns or `*Live` layer exports.

```ts
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export class ExampleService extends Context.Service<
  ExampleService,
  { readonly execute: () => Effect.Effect<Result, ExampleError> }
>()("application/ExampleService", {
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

Service implementations live in `make`; the class exposes its implementation as `static readonly layer`. Compose dependencies with `Layer.provide`. For HTTP APIs, define schemas and endpoints in `api/contract.ts`, implement handlers with `HttpApiBuilder`, and keep cross-cutting authentication in HTTP API middleware.

## Persistence and Cloudflare resources

- **D1 / SQLite:** tenant, device and device-permission metadata. Schema source: `src/database/schema`; migrations: `drizzle/`.
- **Durable Objects:** one `BrokerDO` instance per tenant, configured with SQLite storage. The current implementation uses the Durable Object for WebSocket lifecycle and connection attachments; persistent broker sessions are not implemented yet.
- **KV:** declared as a Worker binding for future tenant configuration/cache use; it is not currently part of request processing.
- **Secrets/config:** `PROVISIONING_API_KEY`, `MQTT_MAX_PACKET_SIZE` and `MQTT_MAX_CLIENTS_PER_TENANT` are declared in `cloudflare.config.ts`. The MQTT limits are configuration placeholders and are not yet enforced by the broker.

Cloudflare binding types are generated by `cf workers types`. Runtime bindings are imported from `cloudflare:workers`; do not maintain a handwritten `Env` interface.

## Development

Requirements: Bun (package manager) and Node.js version from `.node-version` (the `cf` config loader requires Node.js 22.18 or newer).

```sh
vp install
vp run dev
```

Useful project commands:

| Command | Description |
|---|---|
| `vp check` | Format, lint and type-aware checks |
| `vp test` | Run tests |
| `vp run typecheck` | Generate Cloudflare types, then type-check |
| `vp run build` | Build the Worker |
| `vp run db:generate` | Generate Drizzle migrations |
| `vp run dev` | Start local development |
| `vp run deploy` | Deploy the Worker |

Use the Cloudflare `cf` CLI for Worker and D1 operations; this project does not use Wrangler.

### Local configuration

1. Authenticate the Cloudflare CLI and create the D1 database and KV namespace used by this Worker.
2. Set the actual D1 and KV identifiers in `cloudflare.config.ts` where the scaffold placeholders are present.
3. Set `PROVISIONING_API_KEY` in local `.dev.vars` and configure the corresponding Worker secret for remote environments.
4. Apply the SQL migrations in `drizzle/` to the target D1 database.
5. Insert the tenant record before provisioning devices for it.

Never commit `.dev.vars`, `.env`, API keys or Cloudflare credentials.

## Not implemented yet

The current scaffold does not provide production MQTT authentication or authorization, topic publish/subscribe routing, QoS 1/2 delivery, retained-message replay, offline queues, Last Will, keepalive/session lifecycle management, broker resource limits or MQTT conformance coverage. These are required before production use.
