# mqtt-workers

A Cloudflare-native MQTT 3.1.1 over WebSocket platform scaffold.

## Architecture

The platform separates HTTP management APIs from persistent MQTT connections.

```mermaid
flowchart TD
    Client[Device / MQTT Client] --> Worker[Cloudflare Worker]
    Admin[Management Client] --> Worker
    Worker -->|/api/*| API[Effect HTTP API]
    Worker -->|/mqtt/:tenantId| DO[Tenant BrokerDO]
    API --> UseCase[Application Use Cases]
    UseCase --> Repo[Repositories]
    Repo --> D1[(Cloudflare D1)]
    DO --> DOSQL[(Durable Object SQLite)]
    DO <-->|WebSocket| Client
    KV[(Cloudflare KV)] -. "configured for future cache/config use" .-> Worker
```

### Request flow

- **Management API:** requests under `/api/*` are handled by the Effect v4 HTTP API. Contracts are declared with Effect Schema and `HttpApi`; handlers call application use cases.
- **MQTT connection:** requests under `/mqtt/:tenantId` must upgrade to WebSocket. The Worker resolves a Durable Object ID from `tenant:<tenantId>` and forwards the request to that tenant's `BrokerDO`.
- **Tenant isolation:** a tenant is routed to a stable Durable Object instance. Authorization still has to be enforced for every device and topic operation; routing alone is not authorization.

### Data responsibilities

| Component | Responsibility |
| --- | --- |
| Workers | HTTP entrypoint and request dispatch |
| Durable Objects | Tenant-scoped WebSocket connections and broker coordination |
| Durable Object SQLite | Broker-local persistent state |
| D1 | Tenants, devices, credential hashes, and relational metadata |
| KV | Configured for cache/config use; not currently part of the active request flow |

## Project structure

```text
src/
├── index.ts
├── api/
│   ├── contract.ts
│   ├── http.ts
│   └── authentication.ts
├── application/
│   └── devices/
│       └── provision-device.ts
├── broker/
│   ├── broker.do.ts
│   └── mqtt/
│       ├── codec.ts
│       └── codec.test.ts
├── database/
│   ├── database.ts
│   ├── repositories/
│   │   └── device.repository.ts
│   └── schema/
│       ├── devices.ts
│       └── index.ts
└── shared/
    └── crypto.ts

drizzle/                 # D1 SQL migrations
cloudflare.config.ts     # Worker, Durable Object and bindings
drizzle.config.ts        # Drizzle Kit configuration
```

## Design boundaries

- `api`: HTTP contracts, middleware, handlers, and HTTP-specific composition.
- `application`: use cases and application workflows; no direct Cloudflare or Drizzle dependencies.
- `broker`: MQTT protocol codec, WebSocket lifecycle, and tenant broker behavior.
- `database`: D1/Drizzle schema, database service, and repository implementations.
- `shared`: small reusable primitives such as cryptographic helpers.

## Implementation status

This repository is an early-stage scaffold, not a production-ready MQTT broker.

Currently present:
- Worker dispatch for management API and tenant MQTT WebSocket paths.
- Tenant-scoped Durable Object entrypoint.
- MQTT packet codec with unit tests.
- Effect HTTP API health endpoint.
- Bearer-protected device provisioning endpoint.
- D1 schema and device repository.
- Device credential hashing utilities.

Not yet implemented as a complete broker:
- Real MQTT device authentication and authorization.
- PUBLISH/SUBSCRIBE routing and topic ACL enforcement.
- QoS 1 and QoS 2 delivery semantics.
- Retained messages and offline queues.
- Last Will, keepalive/session expiry, and complete reconnect/session behavior.
- Production limits, observability, and MQTT conformance/integration coverage.

The current CONNECT handling is placeholder behavior and must not be treated as device authentication. Do not expose this scaffold to production devices until the missing security and protocol behavior is implemented and tested.

## Development

Requirements: Bun, Node.js version from `.node-version`, Vite+, and the Cloudflare `cf` CLI.

```sh
vp install
vp run dev
vp run typecheck
vp test
vp run build
```

Cloudflare bindings and resources are defined in `cloudflare.config.ts`. Generate Worker binding types with `cf workers types`. D1 schema changes belong in `src/database/schema`; generate migrations with:

```sh
vp run db:generate
```

Set `PROVISIONING_API_KEY` as a local secret and as a Worker secret before calling the protected provisioning endpoint. Never commit local secret files or credentials.
