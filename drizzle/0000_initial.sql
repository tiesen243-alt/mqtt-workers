CREATE TABLE `tenants` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `status` text DEFAULT 'active' NOT NULL,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `devices` (
  `id` text PRIMARY KEY NOT NULL,
  `tenant_id` text NOT NULL,
  `name` text NOT NULL,
  `credential_hash` text NOT NULL,
  `status` text DEFAULT 'active' NOT NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`)
);
--> statement-breakpoint
CREATE INDEX `devices_tenant_idx` ON `devices` (`tenant_id`);
--> statement-breakpoint
CREATE TABLE `device_permissions` (
  `id` text PRIMARY KEY NOT NULL,
  `device_id` text NOT NULL,
  `topic_filter` text NOT NULL,
  `permission` text NOT NULL,
  FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`)
);
--> statement-breakpoint
CREATE INDEX `device_permissions_device_idx` ON `device_permissions` (`device_id`);
