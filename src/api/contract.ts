import * as Schema from "effect/Schema";
import * as HttpApi from "effect/http-api/HttpApi";
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint";
import * as HttpApiGroup from "effect/http-api/HttpApiGroup";
import { Authentication } from "@/api/authentication";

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

export const HealthEndpoint = HttpApiEndpoint.get("health", "/api/health", {
  success: HealthResponse
});

export const ProvisionDeviceEndpoint = HttpApiEndpoint.post("provision", "/api/devices", {
  payload: CreateDevicePayload,
  success: ProvisionDeviceResponse
}).middleware(Authentication);

export const Api = HttpApi.make("mqtt-workers").add(
  HttpApiGroup.make("system").add(HealthEndpoint),
  HttpApiGroup.make("devices").add(ProvisionDeviceEndpoint)
);
