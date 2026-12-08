import { Effect, Layer } from "effect";
import { DatabaseLive } from "../database/database";
import { ProvisionDevice, ProvisionDeviceLive } from "../application/devices/provision-device";
import type { Env } from "../platform/env";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/api/health" && request.method === "GET") {
    return json({ status: "ok", service: "mqtt-workers" });
  }

  if (url.pathname === "/api/devices" && request.method === "POST") {
    const expectedKey = env.PROVISIONING_API_KEY;
    const authorization = request.headers.get("Authorization");
    if (!expectedKey || authorization !== `Bearer ${expectedKey}`) {
      return json({ error: "Unauthorized" }, 401);
    }
    const body = await request.json().catch(() => null) as { tenantId?: string; name?: string } | null;
    if (!body?.tenantId || !body.name) return json({ error: "tenantId and name are required" }, 400);

    const appLayer = Layer.provide(ProvisionDeviceLive, DatabaseLive(env));
    const program = Effect.gen(function* () {
      const provision = yield* ProvisionDevice;
      return yield* provision.execute({ tenantId: body.tenantId!, name: body.name! });
    });

    try {
      const result = await Effect.runPromise(program.pipe(Effect.provide(appLayer)));
      return json(result, 201);
    } catch (error) {
      console.error("[api] device provisioning failed", error);
      return json({ error: "Device provisioning failed" }, 500);
    }
  }

  return json({ error: "Not found" }, 404);
}
