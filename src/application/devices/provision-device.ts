import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { devices } from "@/database/schema";
import { Database } from "@/database/database";
import { randomToken, sha256Hex } from "@/shared/crypto";

export class ProvisionDevice extends Context.Service<
  ProvisionDevice,
  {
    readonly execute: (input: { tenantId: string; name: string }) => Effect.Effect<{
      id: string;
      secret: string;
      name: string;
      tenantId: string;
    }, never>;
  }
>()("ProvisionDevice", {
  make: Effect.gen(function* () {
    const { db } = yield* Database;

    return {
      execute: (input) => Effect.orDie(Effect.gen(function* () {
        const id = `dev_${randomToken(12)}`;
        const secret = randomToken(32);
        const now = Date.now();
        const credentialHash = yield* Effect.tryPromise({
          try: () => sha256Hex(secret),
          catch: () => new Error("Unable to hash device secret")
        });
        yield* db.insert(devices).values({
          id,
          tenantId: input.tenantId,
          name: input.name,
          credentialHash,
          status: "active",
          createdAt: now,
          updatedAt: now
        });
        return { id, secret, name: input.name, tenantId: input.tenantId };
      }))
    };
  })
}) {
  public static readonly layer = Layer.effect(this, this.make);
}
