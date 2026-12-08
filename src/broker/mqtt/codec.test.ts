import { describe, expect, it } from "vitest";
import { decodePacket, encodePacket, readUtf8, writeUtf8 } from "./codec";

describe("MQTT packet codec", () => {
  it("round-trips a packet with an empty body", () => {
    const encoded = encodePacket(13, 0);
    const decoded = decodePacket(encoded);
    expect(decoded).toEqual({ type: 13, flags: 0, body: new Uint8Array() });
  });

  it("round-trips a packet with a multi-byte remaining length", () => {
    const body = new Uint8Array(200).map((_, index) => index & 0xff);
    const decoded = decodePacket(encodePacket(3, 0, body));
    expect(decoded.type).toBe(3);
    expect(decoded.flags).toBe(0);
    expect(decoded.body).toEqual(body);
  });

  it("encodes and decodes MQTT UTF-8 fields", () => {
    const encoded = writeUtf8("sensors/temperature");
    expect(readUtf8(encoded, 0)).toEqual({ value: "sensors/temperature", next: encoded.length });
  });

  it("rejects truncated packets", () => {
    expect(() => decodePacket(new Uint8Array([0xD0]))).toThrow();
  });
});
