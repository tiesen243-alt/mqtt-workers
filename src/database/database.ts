import { env } from "cloudflare:workers";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { D1Client } from "@effect/sql-d1";
import * as D1Drizzle from "drizzle-orm/effect-d1";

export class Database extends Context.Service<Database>()("Database", {
  make: Effect.gen(function* () {
    const db = yield* D1Drizzle.makeWithDefaults({});
    return { db };
  })
}) {
  public static readonly layer = Layer.effect(this, this.make).pipe(
    Layer.provide(D1Client.layer({ db: env.DB }))
  );
}
