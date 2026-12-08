import { Context, Effect, Layer } from "effect";
import { D1Client } from "@effect/sql-d1";
import * as D1Drizzle from "drizzle-orm/effect-d1";
import type { Env } from "../platform/env";

export class Database extends Context.Service<Database>()("Database", {
  make: Effect.gen(function* () {
    const db = yield* D1Drizzle.makeWithDefaults();
    return { db };
  })
}) {}

export const DatabaseLive = (env: Env) =>
  Layer.effect(Database, Database.make).pipe(
    Layer.provide(D1Client.layer({ db: env.DB }))
  );
