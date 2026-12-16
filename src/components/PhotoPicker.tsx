"use client";

import { useEffect, useRef, useState } from "react";
import { loadPhoto, savePhoto, squarePhoto } from "@/lib/photo";
import { alertError, toast } from "@/lib/swal";

// Choisir sa photo de profil (Réglages de l'élève, Paramètres du ou de la prof et de l'admin).

export function PhotoPicker({ id, name }: { id: string; name: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    void loadPhoto(id).then((p) => live && setPhoto(p));
    return () => {
      live = false;
    };
  }, [id]);

  /** Un fichier choisi, ou null pour retirer la photo. */
  async function change(file: File | null) {
    setBusy(true);
    try {
      const image = file && (await squarePhoto(file));
      await savePhoto(image);
      setPhoto(image);
      void toast(image ? "Photo enregistrée" : "Photo retirée");
    } catch (e) {
      void alertError(e instanceof Error ? e.message : "La photo n’a pas pu être enregistrée.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-4">
      <span className="flex h-[72px] w-[72px] flex-none items-center justify-center overflow-hidden rounded-full text-[26px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- image locale (blob: ou data:)
          <img src={photo} alt="Ta photo de profil" className="h-full w-full object-cover" />
        ) : (
          <span aria-hidden>{name.trim()[0]?.toUpperCase() || "🙂"}</span>
        )}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Envoi…" : photo ? "Changer ma photo" : "Ajouter ma photo"}</button>
          {photo && <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => void change(null)}>Retirer</button>}
        </div>
        <p className="m-0 mt-1.5 text-[13px]" style={{ color: "var(--ink-soft)" }}>Visible seulement par ta classe et l’administration.</p>
        <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Choisir une photo" onChange={(e) => e.target.files?.[0] && void change(e.target.files[0])} />
      </div>
    </div>
  );
}
