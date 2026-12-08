import { DurableObject } from "cloudflare:workers";
import type { Env } from "../platform/env";
import { decodeConnect, decodePacket, encodePacket } from "./mqtt/codec";

interface Attachment {
  tenantId: string;
  clientId: string;
  authenticated: boolean;
}

export class BrokerDO extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("WebSocket required", { status: 426 });
    }
    const protocols = request.headers.get("Sec-WebSocket-Protocol")?.split(",").map((v) => v.trim()) ?? [];
    if (!protocols.includes("mqtt")) return new Response("MQTT subprotocol required", { status: 400 });

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      tenantId: new URL(request.url).pathname.split("/").filter(Boolean)[1] ?? "",
      clientId: "",
      authenticated: false
    } satisfies Attachment);

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": "mqtt" }
    });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message === "string") {
      ws.close(1003, "Binary MQTT frames required");
      return;
    }
    try {
      const packet = decodePacket(message);
      const attachment = ws.deserializeAttachment() as Attachment | null;
      if (!attachment) throw new Error("Missing socket attachment");

      if (packet.type === 1) {
        const connect = decodeConnect(packet.body);
        if (connect.protocol !== "MQTT" || connect.version !== 4) {
          ws.send(encodePacket(2, 0, new Uint8Array([0, 1])));
          ws.close(1002, "MQTT 3.1.1 required");
          return;
        }
        // Authentication and routing are intentionally left for the next implementation pass.
        ws.serializeAttachment({ ...attachment, clientId: connect.clientId, authenticated: true });
        ws.send(encodePacket(2, 0, new Uint8Array([0, 0])));
        return;
      }

      if (!attachment.authenticated) throw new Error("CONNECT required");
      if (packet.type === 12) ws.send(encodePacket(13, 0));
      else if (packet.type === 14) ws.close(1000, "Client disconnected");
      else throw new Error(`Unsupported MQTT packet type ${packet.type}`);
    } catch (error) {
      console.error("[mqtt] invalid packet", error);
      ws.close(1002, "MQTT protocol error");
    }
  }
}
