import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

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

export const HealthEndpoint = HttpApiEndpoint.get("health", "/health", {
  success: HealthResponse
});

export const ProvisionDeviceEndpoint = HttpApiEndpoint.post("provision", "/devices", {
  payload: CreateDevicePayload,
  success: ProvisionDeviceResponse
});

export const Api = HttpApi.make("mqtt-workers").add(
  HttpApiGroup.make("system").add(HealthEndpoint),
  HttpApiGroup.make("devices").add(ProvisionDeviceEndpoint)
).prefix("/api");
