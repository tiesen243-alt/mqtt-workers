import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { eq } from "drizzle-orm";
import { Database } from "@/database/database";
import { devices } from "@/database/schema";
import { sha256Hex, constantTimeEqual } from "@/shared/crypto";

export interface DevicePrincipal {
  readonly tenantId: string;
  readonly deviceId: string;
}

export class DeviceRepository extends Context.Service<
  DeviceRepository,
  {
    readonly findActive: (deviceId: string) => Effect.Effect<DevicePrincipal | null, Error>;
    readonly verify: (deviceId: string, secret: string) => Effect.Effect<DevicePrincipal | null, Error>;
  }
>()("DeviceRepository", {
  make: Effect.gen(function* () {
    const { db } = yield* Database;
    const findRow = (deviceId: string) => db.select({
      id: devices.id,
      tenantId: devices.tenantId,
      credentialHash: devices.credentialHash,
      status: devices.status
    }).from(devices).where(eq(devices.id, deviceId)).limit(1);

    return {
      findActive: (deviceId) => Effect.gen(function* () {
        const rows = yield* findRow(deviceId);
        const row = rows[0];
        if (!row || row.status !== "active") return null;
        return { tenantId: row.tenantId, deviceId: row.id };
      }),
      verify: (deviceId, secret) => Effect.gen(function* () {
        const rows = yield* findRow(deviceId);
        const row = rows[0];
        if (!row || row.status !== "active") return null;
        const hash = yield* Effect.tryPromise({
          try: () => sha256Hex(secret),
          catch: () => new Error("Credential hashing failed")
        });
        if (!constantTimeEqual(hash, row.credentialHash)) return null;
        return { tenantId: row.tenantId, deviceId: row.id };
      })
    };
  })
}) {
  public static readonly layer = Layer.effect(this, this.make).pipe(
    Layer.provide(Database.layer)
  );
}
