import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from "node:crypto";

// Notifications Web Push sans bibliothèque : le message chiffré pour l'appareil (RFC 8291, aes128gcm) et la signature
// du serveur (VAPID, RFC 8292). Testé avec l'exemple officiel de la RFC. Serveur seulement.

const b64 = (b: Buffer) => b.toString("base64url");
const un64 = (s: string) => Buffer.from(s, "base64url");

export function createVapidKeys(): { publicKey: string; privateKey: string } {
  const jwk = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" });
  return { publicKey: b64(Buffer.concat([Buffer.from([4]), un64(jwk.x!), un64(jwk.y!)])), privateKey: jwk.d! };
}

/** L'en-tête `Authorization` d'un envoi : un jeton signé, valable 12 h, pour ce service de notification seulement. */
export function vapidHeader(endpoint: string, keys: { publicKey: string; privateKey: string }, subject: string, now = Date.now()): string {
  const pub = un64(keys.publicKey);
  const key = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)), d: keys.privateKey } });
  const part = (o: object) => b64(Buffer.from(JSON.stringify(o)));
  const head = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  return `vapid t=${head}.${b64(sign("sha256", Buffer.from(head), { key, dsaEncoding: "ieee-p1363" }))}, k=${keys.publicKey}`;
}

/** Le corps chiffré d'un envoi. `fixed` : sel et clé imposés, pour le test. */
export function encryptPush(text: string, sub: { p256dh: string; auth: string }, fixed?: { salt: string; privateKey: string }): Buffer {
  const ecdh = createECDH("prime256v1");
  if (fixed) ecdh.setPrivateKey(un64(fixed.privateKey));
  else ecdh.generateKeys();
  const mine = ecdh.getPublicKey();
  const theirs = un64(sub.p256dh);
  const salt = fixed ? un64(fixed.salt) : randomBytes(16);
  const hkdf = (s: Buffer, ikm: Buffer, info: Buffer | string, n: number) => Buffer.from(hkdfSync("sha256", ikm, s, info, n));
  const ikm = hkdf(un64(sub.auth), ecdh.computeSecret(theirs), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, mine]), 32);
  const cipher = createCipheriv("aes-128-gcm", hkdf(salt, ikm, "Content-Encoding: aes128gcm\0", 16), hkdf(salt, ikm, "Content-Encoding: nonce\0", 12));
  const size = Buffer.alloc(5);
  size.writeUInt32BE(4096, 0);
  size[4] = mine.length;
  return Buffer.concat([salt, size, mine, cipher.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
}
