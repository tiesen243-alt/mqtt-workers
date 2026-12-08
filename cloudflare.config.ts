import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "mqtt-workers",
    entrypoint,
    compatibilityDate: "2026-12-08",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true },
    exports: {
      BrokerDO: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      DB: bindings.d1({ name: "mqtt-workers" }),
      CACHE: bindings.kv({ id: "REPLACE_WITH_KV_NAMESPACE_ID" }),
      PROVISIONING_API_KEY: bindings.secret(),
      MQTT_MAX_PACKET_SIZE: bindings.text("65536"),
      MQTT_MAX_CLIENTS_PER_TENANT: bindings.text("10000"),
    },
  },
});
