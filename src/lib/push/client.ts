"use client";

import { apiFetch } from "@/lib/api";
import { dansEspaceAppli, dansLogiciel, estAppli } from "@/lib/plateforme";
import { updatesSupported } from "@/lib/pwa";
import type { PushKind } from "./kinds";

// Les notifications de cet appareil, côté navigateur. Elles passent par le service worker (src/app/sw.js), donc
// seulement en production. Sur iPhone, Safari ne les permet que depuis l'appli ajoutée à l'écran d'accueil.

export type PushSettings = { publicKey: string; kinds: PushKind[]; prefs: Partial<Record<PushKind, boolean>> };
export type PushSupport = "ok" | "logiciel" | "appli" | "iphone" | "dev" | "non";

export function pushSupport(): PushSupport {
  if (dansLogiciel()) return "logiciel"; // le logiciel demande lui-même ses notifications au serveur (electron/main.cjs)
  if (estAppli() || dansEspaceAppli()) return "appli"; // appli Android : pas encore branchée
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return /iPhone|iPad/.test(navigator.userAgent) ? "iphone" : "non";
  return updatesSupported() ? "ok" : "dev";
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function pushSettings(): Promise<PushSettings | null> {
  const r = await apiFetch("/api/notifications", { cache: "no-store" }).catch(() => null);
  return r?.ok ? ((await r.json()) as PushSettings) : null;
}

export async function savePushPrefs(prefs: PushSettings["prefs"]): Promise<boolean> {
  return apiFetch("/api/notifications", json("PUT", { prefs })).then((r) => r.ok, () => false);
}

async function current(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Cet appareil est-il inscrit ? */
export const pushEnabled = () => current().then((s) => !!s && Notification.permission === "granted").catch(() => false);

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Demande la permission puis inscrit l'appareil. Lève une erreur avec une phrase à montrer. */
export async function enablePush(publicKey: string): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Ton navigateur bloque les notifications de KyaCode. Autorise-les dans les réglages du site (le cadenas à côté de l’adresse), puis réessaie.");
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const reg = await navigator.serviceWorker.ready;
  // Une ancienne inscription faite avec une autre clé ferait échouer la nouvelle.
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) }).catch(() => null);
  if (!sub) throw new Error("Ton navigateur n’a pas pu activer les notifications. Réessaie plus tard, ou avec Chrome, Edge ou Firefox.");
  const r = await apiFetch("/api/notifications", json("POST", { subscription: sub.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone })).catch(() => null);
  if (r?.ok) return;
  await sub.unsubscribe();
  throw new Error(((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Le serveur ne répond pas. Réessaie dans un instant.");
}

/** Cet appareil ne reçoit plus rien (bouton, ou déconnexion : sur un ordinateur partagé, rien ne doit rester). */
export async function disablePush(): Promise<void> {
  const sub = await current().catch(() => null);
  if (!sub) return;
  await apiFetch("/api/notifications", json("DELETE", { endpoint: sub.endpoint })).catch(() => null);
  await sub.unsubscribe().catch(() => false);
}
