"use client";

import { useEffect, useState } from "react";
import { enablePush, pushEnabled, pushSettings, pushSupport } from "@/lib/push/client";
import { HEURE_RAPPEL, HEURES_RAPPEL } from "@/lib/rappels";
import { alertError, toast } from "@/lib/swal";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { Switch } from "./NotifSettings";

/** Réglages → Notifications : « Me rappeler de coder », et à quelle heure. */
export function RappelSettings() {
  const heure = useAppStore((s) => s.rappelHeure);
  const setHeure = useAppStore((s) => s.setRappelHeure);
  return (
    <div>
      <Switch
        on={heure !== null}
        label="Me rappeler de coder"
        hint="Si tu ne viens pas de la journée, Kya te rappelle où tu t’étais arrêté·e. Elle n’insiste pas : 5 rappels au plus, de plus en plus espacés."
        onChange={(on) => setHeure(on ? HEURE_RAPPEL : null)}
      />
      {heure !== null && (
        <label className="mt-1 flex min-h-11 items-center justify-between gap-3 text-[14.5px]">
          À partir de
          <select value={heure} onChange={(e) => setHeure(Number(e.target.value))} className="min-h-11 rounded-xl border px-3 text-[14.5px]" style={{ borderColor: "var(--line-strong)", background: "var(--surface)", color: "var(--ink)" }}>
            {HEURES_RAPPEL.map((h) => <option key={h} value={h}>{h} h</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

const REFUS = "cami_rappel_refuse";

/** Accueil : propose une fois les rappels à l'élève connecté·e dont l'appareil ne reçoit pas encore les notifications. */
export function RappelInvite() {
  const role = useAuthStore((s) => s.role);
  const heure = useAppStore((s) => s.rappelHeure);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (role !== "student" || pushSupport() !== "ok" || Notification.permission === "denied" || localStorage.getItem(REFUS)) return;
    let live = true;
    void pushEnabled().then((on) => live && setShow(!on));
    return () => {
      live = false;
    };
  }, [role]);
  if (!show || heure === null) return null;

  const close = () => {
    localStorage.setItem(REFUS, "1");
    setShow(false);
  };
  const accept = async () => {
    setBusy(true);
    try {
      const s = await pushSettings();
      if (!s) throw new Error("Le serveur ne répond pas. Réessaie dans un instant.");
      await enablePush(s.publicKey);
      setShow(false);
      void toast("C’est noté, Kya te fera signe");
    } catch (e) {
      void alertError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="Rappels" className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border p-4" style={{ background: "var(--surface)", borderColor: "var(--line)" }}>
      <p className="m-0 min-w-[220px] flex-1 text-[14.5px]">
        <b>Kya peut te rappeler de coder.</b> Si tu ne viens pas de la journée, une notification à {heure} h te dit où reprendre.
      </p>
      <div className="flex gap-2">
        <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => void accept()}>{busy ? "Activation…" : "Oui, rappelle-moi"}</button>
        <button type="button" className="btn-ghost btn-sm" onClick={close}>Non merci</button>
      </div>
    </section>
  );
}
