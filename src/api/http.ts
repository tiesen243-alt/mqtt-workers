import { env } from "cloudflare:workers";
import { Effect, Layer } from "effect";
import {
  HttpRouter,
  HttpServer,
  HttpServerRequest,
  HttpServerResponse
} from "effect/http";
import { ProvisionDevice, ProvisionDeviceLive } from "@/application/devices/provision-device";
import { DatabaseLive } from "@/database/database";
import {
  Api,
  CreateDevicePayload,
  HealthEndpoint,
  ProvisionDeviceEndpoint
} from "@/api/contract";

// Keep the declarative HttpApi contract beside the concrete router. The
// contract is the source for OpenAPI/client generation; HttpRouter owns the
// Fetch-compatible Worker runtime.
void Api;

const HealthRoute = HttpRouter.add(
  "GET",
  HealthEndpoint.path,
  HttpServerResponse.jsonUnsafe({ status: "ok", service: "mqtt-workers" })
);

const ProvisionDeviceRoute = HttpRouter.add(
  "POST",
  ProvisionDeviceEndpoint.path,
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const expectedKey = env.PROVISIONING_API_KEY;

    if (!expectedKey || request.headers.get("authorization") !== `Bearer ${expectedKey}`) {
      return HttpServerResponse.jsonUnsafe({ error: "Unauthorized" }, { status: 401 });
    }

    const input = yield* HttpRouter.schemaJson(CreateDevicePayload);
    const provisionDevice = yield* ProvisionDevice;
    const result = yield* provisionDevice.execute(input);

    return HttpServerResponse.jsonUnsafe(result, { status: 201 });
  })
);

const ProvisionDeviceLayer = ProvisionDeviceLive.pipe(
  Layer.provide(DatabaseLive)
);

const ApiLayer = Layer.mergeAll(
  HealthRoute,
  ProvisionDeviceRoute
).pipe(
  Layer.provide(ProvisionDeviceLayer),
  Layer.provide(HttpServer.layerServices)
);

// Construct once at module scope. Cloudflare bindings are available through
// cloudflare:workers and the handler is reused across incoming requests.
const api = HttpRouter.toWebHandler(ApiLayer);

export const apiHandler = (request: Request): Promise<Response> =>
  api.handler(request);
