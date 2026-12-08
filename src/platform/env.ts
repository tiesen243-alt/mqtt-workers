export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  PROVISIONING_API_KEY: string;
  MQTT_MAX_PACKET_SIZE: string;
  MQTT_MAX_CLIENTS_PER_TENANT: string;
}
