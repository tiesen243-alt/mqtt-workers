import { apiHandler } from "@/api/http";
export { BrokerDO } from "@/broker/broker.do";

export default {
  async fetch(request: Request, _workerEnv: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/mqtt/")) {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("WebSocket required", { status: 426 });
      }
      const tenantId = url.pathname.slice("/mqtt/".length);
      if (!tenantId || tenantId.includes("/")) {
        return new Response("Invalid tenant", { status: 400 });
      }
      const exports = (ctx as ExecutionContext & {
        exports: { BrokerDO: DurableObjectNamespace };
      }).exports;
      const id = exports.BrokerDO.idFromName(`tenant:${tenantId}`);
      return exports.BrokerDO.get(id).fetch(request);
    }

    if (url.pathname.startsWith("/api/")) return apiHandler(request);

    return new Response("Not Found", { status: 404 });
  },
} satisfies ExportedHandler;
