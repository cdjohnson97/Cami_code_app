"use client";

import { useEffect, useState } from "react";
import { PUSH_KINDS, type PushKind } from "@/lib/push/kinds";
import { disablePush, enablePush, pushEnabled, pushSettings, pushSupport, savePushPrefs, type PushSettings } from "@/lib/push/client";
import { alertError, toast } from "@/lib/swal";

// Réglages → Notifications : les recevoir sur cet appareil (téléphone ou ordinateur, même KyaCode fermé), et choisir lesquelles.

const WHY = {
  logiciel: "Tu les reçois sur ce PC, même fenêtre fermée, tant que l’icône KyaCode est près de l’horloge. Clic droit sur cette icône pour lancer KyaCode au démarrage de Windows.",
  appli: "Dans l’appli Android, ces notifications n’arrivent pas encore. Active-les depuis le site, dans ton navigateur.",
  iphone: "Sur iPhone, ajoute d’abord KyaCode à l’écran d’accueil (bouton Partager, puis « Sur l’écran d’accueil »), et reviens ici depuis l’appli.",
  dev: "Disponible sur le site en ligne seulement.",
  non: "Ce navigateur ne sait pas recevoir de notifications. Essaie avec Chrome, Edge ou Firefox.",
};

export function Switch({ on, label, hint, disabled, onChange }: { on: boolean; label: string; hint?: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex min-h-12 w-full items-center gap-3 py-1.5 text-left disabled:opacity-60">
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px]">{label}</span>
        {hint && <span className="block text-[13px]" style={{ color: "var(--ink-soft)" }}>{hint}</span>}
      </span>
      <span aria-hidden className="relative h-7 w-12 flex-none rounded-full transition-colors" style={{ background: on ? "var(--accent)" : "var(--line-strong)" }}>
        <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform" style={{ transform: on ? "translateX(20px)" : "none" }} />
      </span>
    </button>
  );
}

export function NotifSettings() {
  const [data, setData] = useState<PushSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void Promise.all([pushSettings(), pushEnabled()]).then(([d, enabled]) => {
      if (!live) return;
      setData(d);
      setFailed(!d);
      setOn(enabled);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!data) return <p role="status" className="m-0 text-[14px]" style={{ color: "var(--ink-soft)" }}>{failed ? "Impossible de lire tes préférences. Vérifie ta connexion et reviens ici." : "Chargement…"}</p>;
  const support = pushSupport();

  async function device(next: boolean) {
    setBusy(true);
    try {
      if (next) await enablePush(data!.publicKey);
      else await disablePush();
      setOn(next);
      void toast(next ? "Notifications activées" : "Notifications coupées sur cet appareil");
    } catch (e) {
      void alertError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function kind(k: PushKind, next: boolean) {
    const before = data!;
    setData({ ...before, prefs: { ...before.prefs, [k]: next } });
    if (await savePushPrefs({ [k]: next })) return;
    setData((d) => d && { ...d, prefs: { ...d.prefs, [k]: !next } });
    void alertError("Ton choix n’a pas pu être enregistré. Réessaie.");
  }

  return (
    <>
      {support === "ok" ? (
        <Switch on={on} disabled={busy} label="Recevoir les notifications sur cet appareil" hint="Même quand KyaCode est fermé." onChange={(v) => void device(v)} />
      ) : (
        <p className="m-0 text-[14px]" style={{ color: "var(--ink-soft)" }}>{WHY[support]}</p>
      )}
      <fieldset className="m-0 mt-3 border-0 border-t p-0 pt-3" style={{ borderColor: "var(--line)" }}>
        <legend className="sr-only">Ce dont tu veux être prévenu·e</legend>
        <p className="m-0 mb-1 text-[14px] font-semibold" aria-hidden>Me prévenir pour</p>
        {data.kinds.map((k) => (
          <Switch key={k} on={data.prefs[k] !== false} label={PUSH_KINDS[k]} onChange={(v) => void kind(k, v)} />
        ))}
      </fieldset>
      <p className="m-0 mt-2 text-[13px]" style={{ color: "var(--ink-soft)" }}>Ces choix valent pour tous tes appareils.</p>
    </>
  );
}
