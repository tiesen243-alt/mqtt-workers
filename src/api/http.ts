import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { ProvisionDevice, ProvisionDeviceLive } from "@/application/devices/provision-device";
import { DatabaseLive } from "@/database/database";
import { Api } from "@/api/contract";
import { ProvisioningAuthLive } from "@/api/middleware/provisioning-auth";

const HealthGroupLive = HttpApiBuilder.group(Api, "system", (handlers) =>
  handlers.handle("health", () =>
    Effect.succeed({ status: "ok" as const, service: "mqtt-workers" })
  )
);

const DeviceServicesLive = ProvisionDeviceLive.pipe(
  Layer.provide(DatabaseLive)
);

const DevicesGroupLive = HttpApiBuilder.group(Api, "devices", (handlers) =>
  Effect.gen(function* () {
    const provisionDevice = yield* ProvisionDevice;

    return handlers.handle("provision", ({ payload }) =>
      provisionDevice.execute(payload)
    );
  })
).pipe(
  Layer.provide(DeviceServicesLive)
);

const ApiLayer = HttpApiBuilder.layer(Api).pipe(
  Layer.provide([
    HealthGroupLive,
    DevicesGroupLive,
    ProvisioningAuthLive
  ])
);

// Build the Fetch handler once. HttpApiBuilder runs the declared auth
// middleware before the protected endpoint handler.
const api = HttpRouter.toWebHandler(ApiLayer);

export const apiHandler = (request: Request): Promise<Response> =>
  api.handler(request);
