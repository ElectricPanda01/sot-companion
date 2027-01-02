/**
 * Sends notifications through the service of each browser's maker, which is the only way to reach a closed app.
 * They are encrypted for the device (RFC 8291), so that service can't read them, and signed (RFC 8292), so nobody else can send any.
 */
import crypto from "node:crypto";
import { errorText, log } from "./config.ts";
import { readKv, writeKv } from "./db.ts";

export interface Subscription { endpoint: string; p256dh: string; auth: string }
/** Only the services browsers use, so a made-up subscription can't point this server at something else. */
const SERVICES = /^https:\/\/(?:[\w-]+\.)*(?:fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//;
const bytes = (v: unknown) => Buffer.from(String(v ?? ""), "base64url");
/** What the browser gave, or null when it can't be one. */
export function readSubscription(v: any): Subscription | null {
  const s = { endpoint: String(v?.endpoint ?? ""), p256dh: String(v?.keys?.p256dh ?? ""), auth: String(v?.keys?.auth ?? "") };
  return s.endpoint.length < 2000 && SERVICES.test(s.endpoint) && bytes(s.p256dh).length === 65 && bytes(s.p256dh)[0] === 4 && bytes(s.auth).length === 16 ? s : null;
}

interface Keys { publicKey: string; privateKey: string }
/** Made once and kept: devices only accept notifications signed with the key they signed up with. */
function keys(): Keys {
  const kept = readKv<Keys | null>("pushKeys", null);
  if (kept) return kept;
  const pair = crypto.createECDH("prime256v1");
  const publicKey = pair.generateKeys("base64url");
  const secret = pair.getPrivateKey(); // leading zeros are left off, and the signature needs all 32 bytes
  const made = { publicKey, privateKey: Buffer.concat([Buffer.alloc(32 - secret.length), secret]).toString("base64url") };
  writeKv("pushKeys", made);
  return made;
}
export const publicKey = () => keys().publicKey;

const json = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
function signature(endpoint: string): string {
  const k = keys();
  const point = bytes(k.publicKey);
  const key = crypto.createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: k.privateKey, x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33).toString("base64url") } });
  // The services want a contact. This one is a placeholder on purpose, so nothing about the player is sent.
  const claim = `${json({ typ: "JWT", alg: "ES256" })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:companion@example.com" })}`;
  return `vapid t=${claim}.${crypto.sign("sha256", Buffer.from(claim), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}, k=${k.publicKey}`;
}

const derive = (secret: Buffer, salt: Buffer, info: Buffer | string, length: number) => Buffer.from(crypto.hkdfSync("sha256", secret, salt, info, length));
export function encrypt(text: string, to: Subscription): Buffer {
  const own = crypto.createECDH("prime256v1");
  const from = own.generateKeys();
  const device = bytes(to.p256dh);
  const salt = crypto.randomBytes(16);
  const secret = derive(own.computeSecret(device), bytes(to.auth), Buffer.concat([Buffer.from("WebPush: info\0"), device, from]), 32);
  const cipher = crypto.createCipheriv("aes-128-gcm", derive(secret, salt, "Content-Encoding: aes128gcm\0", 16), derive(secret, salt, "Content-Encoding: nonce\0", 12));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([from.length]), from, cipher.update(text), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
}

/** Sends one notification. `gone` means the device no longer wants any. `keep` is how long the service may hold it, in seconds. */
export async function send(to: Subscription, text: string, keep: number): Promise<"sent" | "gone" | "failed"> {
  const host = new URL(to.endpoint).host;
  try {
    const res = await fetch(to.endpoint, {
      method: "POST",
      headers: { Authorization: signature(to.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(keep), Urgency: "high" },
      body: new Uint8Array(encrypt(text, to)),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return "sent";
    if (res.status === 404 || res.status === 410) return "gone";
    log("notify", `${host} answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  } catch (e) {
    log("notify", `${host} can't be reached: ${errorText(e)}`);
  }
  return "failed";
}
