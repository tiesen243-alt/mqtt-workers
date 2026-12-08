import { Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { AuthenticationLive, Authenticated } from "@/api/authentication";
import { Api } from "@/api/contract";
import { ProvisionDevice, ProvisionDeviceLive } from "@/application/devices/provision-device";
import { DatabaseLive } from "@/database/database";

const SystemHandlers = HttpApiBuilder.group(Api, "system", (handlers) =>
  handlers.handle("health", () =>
    Effect.succeed({ status: "ok" as const, service: "mqtt-workers" })
  )
);

const DeviceHandlers = HttpApiBuilder.group(Api, "devices", (handlers) =>
  handlers.handle("provision", Effect.fn(function* ({ payload }) {
    // The Authentication middleware has already validated the bearer token
    // and provided this request-scoped principal.
    yield* Authenticated;
    const provision = yield* ProvisionDevice;
    return yield* provision.execute(payload);
  }))
);

const ProvisioningLayer = ProvisionDeviceLive.pipe(
  Layer.provide(DatabaseLive)
);

const ApiLayer = HttpApiBuilder.layer(Api).pipe(
  Layer.provide([
    SystemHandlers,
    DeviceHandlers,
    AuthenticationLive,
    ProvisioningLayer,
    HttpServer.layerServices
  ])
);

const api = HttpRouter.toWebHandler(ApiLayer);

export const apiHandler = (request: Request): Promise<Response> =>
  api.handler(request);
