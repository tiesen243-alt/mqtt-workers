import { env } from "cloudflare:workers";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware";
import * as HttpApiSecurity from "effect/http-api/HttpApiSecurity";
import { constantTimeEqual } from "@/shared/crypto";

export class Authenticated extends Context.Service<
  Authenticated,
  { readonly scope: "device:provision" }
>()("api/Authenticated") {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  "Unauthorized",
  { message: Schema.String },
  { httpApiStatus: 401 }
) {}

export class Authentication extends HttpApiMiddleware.Service<
  Authentication,
  { provides: Authenticated }
>()("api/Authentication", {
  security: { bearer: HttpApiSecurity.bearer },
  error: Unauthorized
}) {
  public static readonly layer = Layer.effect(
    this,
    Effect.succeed(
      this.of({
        bearer: Effect.fn(function* (httpEffect, { credential }) {
          const expected = env.PROVISIONING_API_KEY;
          const actual = Redacted.value(credential);

          if (!expected || !actual || !constantTimeEqual(actual, expected)) {
            return yield* new Unauthorized({ message: "Invalid bearer token" });
          }

          return yield* Effect.provideService(httpEffect, Authenticated, {
            scope: "device:provision"
          });
        })
      })
    )
  );
}
