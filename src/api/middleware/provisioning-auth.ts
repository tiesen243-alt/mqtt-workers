import { env } from "cloudflare:workers";
import { Effect, Layer, Redacted } from "effect";
import { HttpApiError, HttpApiMiddleware } from "effect/http-api";
import { ProvisioningAuth } from "@/api/contract";
import { constantTimeEqual } from "@/shared/crypto";

export const ProvisioningAuthLive = Layer.succeed(ProvisioningAuth, {
  token: (httpEffect, { credential }) => {
    const expected = env.PROVISIONING_API_KEY;
    const supplied = Redacted.value(credential);

    if (!expected || !constantTimeEqual(supplied, expected)) {
      return Effect.fail(new HttpApiError.Unauthorized());
    }

    return httpEffect;
  }
});
