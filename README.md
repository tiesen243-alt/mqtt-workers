# mqtt-workers

Cloudflare-native MQTT 3.1.1 over WebSocket platform scaffold using Workers, tenant-scoped Durable Objects, Effect v4, and D1.

> **Status:** early-stage scaffold, not production-ready. MQTT CONNECT currently accepts clients without verifying device credentials. Do not connect production devices.

## System architecture

```mermaid
flowchart TD
    Device[MQTT Device] --> Worker[Cloudflare Worker]
    Admin[Management Client] --> Worker
    Worker -->|/mqtt/:tenantId| Broker[BrokerDO per tenant]
    Worker -->|/api/*| Http[Effect HTTP API]
    Broker <-->|WebSocket| Device
    Http --> Auth[Authentication Middleware]
    Auth --> UseCase[Application Use Cases]
    UseCase --> DBService[Database Service]
    DBService --> D1[(D1 / SQLite)]
    Broker -. configured SQLite storage .-> DOSQL[(Durable Object SQLite)]
    KV[(KV)] -. configured, not active in request flow .- Worker
```

### Runtime flow

**MQTT:** `src/index.ts` validates the WebSocket upgrade path, derives a Durable Object ID from `tenant:<tenantId>`, and forwards the request to that tenant's `BrokerDO`. The Durable Object accepts the `mqtt` WebSocket subprotocol and processes binary MQTT packets through the codec.

Current packet handling is limited to CONNECT parsing and CONNACK, PINGREQ/PINGRESP, and DISCONNECT. CONNECT is currently marked authenticated without checking a device credential. Other packet types are rejected.

**Management API:** requests under `/api/*` are handled by the Effect HTTP API. Endpoint schemas and middleware are declared in the contract; handlers invoke application use cases. Device provisioning uses bearer authentication against `PROVISIONING_API_KEY` and persists device metadata and a credential hash in D1. The tenant must already exist in the `tenants` table.

## Project structure

```text
src/
├── index.ts                         # Worker entrypoint and route dispatch
├── api/
│   ├── contract.ts                  # Effect HTTP API schemas and endpoints
│   ├── authentication.ts            # Provisioning bearer middleware
│   └── http.ts                      # HTTP handlers and layer composition
├── application/
│   └── devices/
│       └── provision-device.ts      # Device provisioning use case
├── broker/
│   ├── broker.do.ts                 # Tenant Durable Object / WebSocket lifecycle
│   └── mqtt/
│       ├── codec.ts                 # MQTT packet codec
│       └── codec.test.ts            # Codec tests
├── database/
│   ├── database.ts                  # D1 / Drizzle service
│   ├── repositories/                # Persistence services
│   └── schema/                      # Drizzle SQLite schema
└── shared/
    └── crypto.ts                    # Web Crypto helpers

drizzle/                              # SQL migrations
cloudflare.config.ts                  # Worker, DO and binding declarations
drizzle.config.ts                     # Drizzle Kit configuration
vite.config.ts                        # Vite+ / Cloudflare plugin
tsconfig.json                         # TypeScript and @/* alias
```

### Component responsibilities

- `api`: transport contracts, middleware, HTTP handlers, and HTTP layer composition.
- `application`: use cases and application workflows.
- `broker`: MQTT packet codec and tenant-scoped WebSocket broker behavior.
- `database`: D1 access, Drizzle schema, and persistence services.
- `shared`: small reusable primitives.

## API surface

| Method / path | Purpose | Authentication |
|---|---|---|
| `GET /api/health` | Health response | None |
| `POST /api/devices` | Provision a device | Bearer `PROVISIONING_API_KEY` |
| `GET /mqtt/:tenantId` (WebSocket) | Connect to tenant broker | MQTT device auth not implemented |

Provisioning payload:

```json
{
  "tenantId": "tenant-id",
  "name": "sensor-01"
}
```

The response includes a generated device ID and secret. Store the secret securely; it is not returned again.

## Effect v4 conventions

Use namespace imports from individual module paths and the Effect v4 service/layer pattern. Do not use Effect v3 patterns or `*Live` exports.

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

Implementations live in `make`; the service exposes `static readonly layer`. Compose dependencies with `Layer.provide`. HTTP API schemas/endpoints belong in `api/contract.ts`, handlers in `api/http.ts`, and cross-cutting auth in HTTP API middleware.

## Data and Cloudflare resources

- **D1 / SQLite:** tenant, device, and device-permission metadata. Schema: `src/database/schema`; migrations: `drizzle/`.
- **Durable Objects:** one `BrokerDO` per tenant, configured with SQLite storage. Current broker code uses WebSocket attachments for connection metadata; persistent MQTT sessions are not implemented.
- **KV:** configured for future cache/config use; not currently used in request processing.
- **Bindings/secrets:** declared in `cloudflare.config.ts`. `MQTT_MAX_PACKET_SIZE` and `MQTT_MAX_CLIENTS_PER_TENANT` are currently configuration values, not enforced broker limits.

Runtime bindings are imported from `cloudflare:workers`. Generate their types with `cf workers types`; do not maintain a handwritten `Env` interface.

## Development

Requirements: Bun and Node.js 22.18 or newer.

```sh
vp install
vp run dev
vp check
vp test
vp run typecheck
vp run build
vp run db:generate
```

Use the Cloudflare `cf` CLI for Worker and D1 operations; this project does not use Wrangler. Local secrets belong in `.dev.vars`; never commit them.

## Not implemented

The scaffold does not yet provide device credential verification, topic publish/subscribe routing, ACL enforcement, QoS 1/2 delivery, retained messages, offline queues, Last Will, keepalive/session expiry, complete reconnect behavior, enforced broker limits, or MQTT conformance coverage. These are required before production use.
