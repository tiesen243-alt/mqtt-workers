import { Schema } from "effect";
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSecurity
} from "effect/http-api";

export const CreateDevicePayload = Schema.Struct({
  tenantId: Schema.String,
  name: Schema.String
});

export const HealthResponse = Schema.Struct({
  status: Schema.Literal("ok"),
  service: Schema.String
});

export const ProvisionDeviceResponse = Schema.Struct({
  id: Schema.String,
  secret: Schema.String,
  name: Schema.String,
  tenantId: Schema.String
});

// Authentication is part of the API contract. The implementation is supplied
// by the server layer, and authenticated endpoints receive it automatically.
export class ProvisioningAuth extends HttpApiMiddleware.Service<ProvisioningAuth>()(
  "ProvisioningAuth",
  {
    error: HttpApiError.Unauthorized,
    security: { token: HttpApiSecurity.bearer }
  }
) {}

export const HealthGroup = HttpApiGroup.make("system").add(
  HttpApiEndpoint.get("health", "/api/health", {
    success: HealthResponse
  })
);

export const DevicesGroup = HttpApiGroup.make("devices").add(
  HttpApiEndpoint.post("provision", "/api/devices", {
    payload: CreateDevicePayload,
    success: ProvisionDeviceResponse
  })
).middleware(ProvisioningAuth);

export const Api = HttpApi.make("mqtt-workers").add(
  HealthGroup,
  DevicesGroup
);
