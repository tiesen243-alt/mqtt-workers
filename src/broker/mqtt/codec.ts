export interface MqttPacket {
  readonly type: number;
  readonly flags: number;
  readonly body: Uint8Array;
}

export function decodePacket(input: ArrayBuffer | ArrayBufferView): MqttPacket {
  const bytes = input instanceof ArrayBuffer
    ? new Uint8Array(input)
    : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (bytes.length < 2) throw new Error("MQTT packet is truncated");
  const type = bytes[0]! >> 4;
  const flags = bytes[0]! & 0x0f;
  let multiplier = 1;
  let remainingLength = 0;
  let offset = 1;
  let digit = 0;
  do {
    if (offset >= bytes.length || offset > 4) throw new Error("Invalid MQTT remaining length");
    digit = bytes[offset++]!;
    remainingLength += (digit & 0x7f) * multiplier;
    multiplier *= 128;
  } while ((digit & 0x80) !== 0);
  if (bytes.length - offset !== remainingLength) throw new Error("MQTT packet length mismatch");
  return { type, flags, body: bytes.slice(offset) };
}

export function encodePacket(type: number, flags: number, body: Uint8Array = new Uint8Array()): ArrayBuffer {
  const length: number[] = [];
  let remaining = body.length;
  do {
    let digit = remaining % 128;
    remaining = Math.floor(remaining / 128);
    if (remaining > 0) digit |= 0x80;
    length.push(digit);
  } while (remaining > 0);
  const out = new Uint8Array(1 + length.length + body.length);
  out[0] = (type << 4) | flags;
  out.set(length, 1);
  out.set(body, 1 + length.length);
  return out.buffer;
}

export function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

export function readUtf8(bytes: Uint8Array, offset: number): { value: string; next: number } {
  const length = readUint16(bytes, offset);
  const start = offset + 2;
  return { value: new TextDecoder().decode(bytes.slice(start, start + length)), next: start + length };
}

export function writeUint16(value: number): Uint8Array {
  return new Uint8Array([(value >> 8) & 0xff, value & 0xff]);
}

export function writeUtf8(value: string): Uint8Array {
  const encoded = new TextEncoder().encode(value);
  if (encoded.length > 0xffff) throw new Error("MQTT UTF-8 field too long");
  const result = new Uint8Array(2 + encoded.length);
  result.set(writeUint16(encoded.length), 0);
  result.set(encoded, 2);
  return result;
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((total, part) => total + part.length, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

export function decodeConnect(body: Uint8Array) {
  let offset = 0;
  const protocol = readUtf8(body, offset); offset = protocol.next;
  const version = body[offset++]!;
  const connectFlags = body[offset++]!;
  const keepAlive = readUint16(body, offset); offset += 2;
  const client = readUtf8(body, offset); offset = client.next;
  const usernameFlag = (connectFlags & 0x80) !== 0;
  const passwordFlag = (connectFlags & 0x40) !== 0;
  let username: string | undefined;
  let password: string | undefined;
  if (connectFlags & 0x04) { const willTopic = readUtf8(body, offset); offset = willTopic.next; const willLength = readUint16(body, offset); offset += 2 + willLength; }
  if (usernameFlag) { const field = readUtf8(body, offset); username = field.value; offset = field.next; }
  if (passwordFlag) { const field = readUtf8(body, offset); password = field.value; offset = field.next; }
  return { protocol: protocol.value, version, connectFlags, keepAlive, clientId: client.value, username, password };
}

export function decodePublish(body: Uint8Array, flags: number) {
  let offset = 0;
  const topic = readUtf8(body, offset); offset = topic.next;
  const qos = (flags >> 1) & 0x03;
  let packetId: number | undefined;
  if (qos > 0) { packetId = readUint16(body, offset); offset += 2; }
  return { topic: topic.value, qos, dup: (flags & 0x08) !== 0, retain: (flags & 0x01) !== 0, packetId, payload: body.slice(offset) };
}

export function decodeSubscribe(body: Uint8Array) {
  let offset = 0;
  const packetId = readUint16(body, offset); offset += 2;
  const subscriptions: Array<{ filter: string; qos: number }> = [];
  while (offset < body.length) {
    const field = readUtf8(body, offset); offset = field.next;
    const qos = body[offset++]!;
    subscriptions.push({ filter: field.value, qos });
  }
  return { packetId, subscriptions };
}
