import { env } from "cloudflare:workers";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { HttpApiMiddleware, HttpApiSecurity } from "effect/http-api";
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
}) {}

export const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.succeed(
    Authentication.of({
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
