import { createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createVapidKeys, encryptPush, vapidHeader } from "@/lib/push/crypto";
import { cleanPushPrefs, cleanSubscription } from "@/lib/push/kinds";

const P256DH = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const AUTH = "BTBZMqHH6r4Tts7J_aSIgg";

describe("notifications", () => {
  it("chiffre comme l'exemple officiel (RFC 8291, section 5)", () => {
    const out = encryptPush("When I grow up, I want to be a watermelon", { p256dh: P256DH, auth: AUTH }, { salt: "DGv6ra1nlYgDCS1FRnbzlw", privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" });
    expect(out.toString("base64url")).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });
  it("signe un jeton que la clé publique vérifie, pour ce seul service", () => {
    const keys = createVapidKeys();
    const h = vapidHeader("https://fcm.googleapis.com/fcm/send/abc", keys, "https://exemple.org", 0);
    const [, a, b, c] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=/.exec(h)!;
    expect(JSON.parse(Buffer.from(b, "base64url").toString())).toEqual({ aud: "https://fcm.googleapis.com", exp: 43200, sub: "https://exemple.org" });
    const pub = Buffer.from(keys.publicKey, "base64url");
    const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${a}.${b}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(c, "base64url"))).toBe(true);
  });
  it("n'accepte que les services de notification des navigateurs", () => {
    const sub = (endpoint: string) => cleanSubscription({ endpoint, keys: { p256dh: P256DH, auth: AUTH } });
    expect(sub("https://fcm.googleapis.com/fcm/send/x")).not.toBeNull();
    expect(sub("https://updates.push.services.mozilla.com/wpush/v2/x")).not.toBeNull();
    expect(sub("https://web.push.apple.com/x")).not.toBeNull();
    for (const bad of ["http://fcm.googleapis.com/x", "https://169.254.169.254/x", "https://fcm.googleapis.com.mechant.org/x", "https://localhost/x", "https://fcm.googleapis.com:8443/x", "pas une adresse"]) expect(sub(bad)).toBeNull();
    expect(cleanSubscription({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "court", auth: AUTH } })).toBeNull();
    expect(cleanSubscription(null)).toBeNull();
  });
  it("valide les préférences", () => {
    expect(cleanPushPrefs({ devoirs: false, messages: true })).toEqual({ devoirs: false, messages: true });
    for (const bad of [{}, { role: true }, { devoirs: "non" }, { constructor: true }, [], null]) expect(cleanPushPrefs(bad)).toBeNull();
  });
});
