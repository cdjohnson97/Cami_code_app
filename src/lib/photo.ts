"use client";

import { create } from "zustand";
import { apiFetch } from "./api";
import { AVATAR_MAX_BYTES, AVATAR_SIZE } from "./avatar";

// Ma photo de profil, côté navigateur : recadrer au centre, réduire, envoyer. `usePhotoVersion` change l'adresse des
// images après un changement, sinon le navigateur garderait l'ancienne quelques minutes.

const useVersion = create<{ v: number }>(() => ({ v: 0 }));
export const usePhotoVersion = () => useVersion((s) => s.v);

/** Une photo carrée et petite, en JPEG : le lieu et l'appareil notés dans la photo d'origine disparaissent. */
export async function squarePhoto(file: File): Promise<string> {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error("Ce fichier n’est pas une photo que ton navigateur sait lire.");
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  c.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  img.close();
  for (const q of [0.86, 0.7, 0.5]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length * 0.75 < AVATAR_MAX_BYTES) return url;
  }
  throw new Error("Cette photo est trop lourde.");
}

export async function savePhoto(image: string | null): Promise<void> {
  const r = await apiFetch("/api/me/photo", image ? { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image }) } : { method: "DELETE" });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "La photo n’a pas pu être enregistrée.");
  useVersion.setState({ v: Date.now() });
}

/** Ma photo actuelle (adresse locale `blob:`), ou null. Passe par `apiFetch` : marche aussi dans les applis. */
export async function loadPhoto(id: string): Promise<string | null> {
  const r = await apiFetch(`/api/avatars/${id}?v=${Date.now()}`).catch(() => null);
  const blob = r?.ok ? await r.blob() : null;
  return blob && blob.type !== "image/gif" ? URL.createObjectURL(blob) : null;
}
