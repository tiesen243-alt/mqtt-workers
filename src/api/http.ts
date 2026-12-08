import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServer from "effect/http/HttpServer";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
import { Authentication } from "@/api/authentication";
import { Api } from "@/api/contract";
import { ProvisionDevice } from "@/application/devices/provision-device";
import { Database } from "@/database/database";

const SystemHandlers = HttpApiBuilder.group(Api, "system", (handlers) =>
  handlers.handle("health", () =>
    Effect.succeed({ status: "ok" as const, service: "mqtt-workers" })
  )
);

const DeviceHandlers = HttpApiBuilder.group(Api, "devices", (handlers) =>
  handlers.handle("provision", Effect.fn(function* ({ payload }) {
    const provision = yield* ProvisionDevice;
    return yield* provision.execute(payload);
  }))
).pipe(
  Layer.provide([
    Authentication.layer,
    ProvisionDevice.layer.pipe(Layer.provide(Database.layer))
  ])
);

const ApiLayer = HttpApiBuilder.layer(Api).pipe(
  Layer.provide([SystemHandlers, DeviceHandlers])
);

const { handler } = HttpRouter.toWebHandler(
  ApiLayer.pipe(Layer.provide(HttpServer.layerServices))
);

export const apiHandler = (request: Request): Promise<Response> =>
  handler(request, {} as never);
