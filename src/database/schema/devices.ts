import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const tenants = sqliteTable("tenants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  status: text("status", { enum: ["active", "suspended"] }).notNull().default("active"),
  createdAt: integer("created_at", { mode: "number" }).notNull()
});

export const devices = sqliteTable("devices", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id),
  name: text("name").notNull(),
  credentialHash: text("credential_hash").notNull(),
  status: text("status", { enum: ["active", "inactive", "revoked"] }).notNull().default("active"),
  createdAt: integer("created_at", { mode: "number" }).notNull(),
  updatedAt: integer("updated_at", { mode: "number" }).notNull()
}, (table) => [index("devices_tenant_idx").on(table.tenantId)]);

export const devicePermissions = sqliteTable("device_permissions", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().references(() => devices.id),
  topicFilter: text("topic_filter").notNull(),
  permission: text("permission", { enum: ["publish", "subscribe"] }).notNull()
}, (table) => [index("device_permissions_device_idx").on(table.deviceId)]);
