"use client";

// Première connexion : le profil, étape par étape (prénom + nom, pays, code de classe), puis Mishka
// présente Kya et son atelier. Affiché une seule fois par compte (`profileDone`, synchronisé), seulement
// une fois le compte relu (`syncStatus === "synced"`), jamais pendant les histoires plein écran.
import { apiFetch } from "@/lib/api";
import { useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { cloudEnabled } from "@/lib/cloud/config";
import { accord } from "@/lib/genre";
import { Mascot } from "./Mascot";
import { GenderChoice } from "./GenderChoice";
import { MishkaFigure } from "./mishka/MishkaFigure";

const COUNTRIES = [
  "Congo (Brazzaville)", "RD Congo", "Gabon", "Cameroun", "Côte d’Ivoire", "Sénégal", "Mali", "Burkina Faso",
  "Bénin", "Togo", "Guinée", "Niger", "Tchad", "Centrafrique", "Madagascar", "Maroc", "Algérie", "Tunisie",
  "France", "Belgique", "Suisse", "Canada", "Haïti", "Autre",
];

type Step = "name" | "country" | "class" | "mishka";
const STEPS: Step[] = ["name", "country", "class", "mishka"];

/** Le profil reste à remplir : compte connecté, relu, et jamais complété. */
export function useNeedsProfile(): boolean {
  const user = useAuthStore((s) => s.user);
  const synced = useAuthStore((s) => s.syncStatus === "synced");
  const done = useAppStore((s) => s.profileDone);
  const pro = useAppStore((s) => s.espace === "pro"); // ses questions (classe, look de Kya) sont pour les élèves
  return cloudEnabled && !!user && synced && !done && !pro;
}

export function ProfileOnboarding() {
  // Monté seulement quand il le faut : les champs se pré-remplissent avec le compte déjà relu.
  return useNeedsProfile() ? <ProfileSteps /> : null;
}

function ProfileSteps() {
  const reduced = !!useReducedMotion();
  const s = useAppStore();
  const role = useAuthStore((a) => a.role);
  const authName = useAuthStore((a) => a.user?.name ?? null);
  const [step, setStep] = useState<Step>("name");
  const [first, setFirst] = useState(() => s.name ?? authName?.split(" ")[0] ?? "");
  const [last, setLast] = useState(() => s.lastName ?? authName?.split(" ").slice(1).join(" ") ?? "");
  const [country, setCountry] = useState(s.country ?? "Congo (Brazzaville)");
  const [code, setCode] = useState("");
  const [classMsg, setClassMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const idx = STEPS.indexOf(step);
  const isStudent = role !== "teacher" && role !== "admin";
  const ready = accord(s.gender, "prêt", "prête", "prêt·e");

  function next() {
    const n = STEPS[idx + 1];
    setStep(n === "class" && !isStudent ? "mishka" : n);
  }

  function finish(to?: "atelier") {
    s.saveProfile({ name: first.trim() || null, lastName: last.trim() || null, country: country.trim() || null });
    if (to) s.goTo(to);
  }

  async function join(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setClassMsg(null);
    try {
      const res = await apiFetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", code: code.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; class?: { id?: string; name?: string } };
      if (!res.ok) {
        setClassMsg({ ok: false, text: data.error ?? "Ce code ne marche pas. Vérifie-le avec ton enseignant·e." });
      } else {
        if (data.class?.id) s.setClassId(data.class.id);
        setClassMsg({ ok: true, text: `C’est fait, tu es dans la classe${data.class?.name ? ` « ${data.class.name} »` : ""} ! 🎉` });
        window.setTimeout(next, 1300);
      }
    } catch {
      setClassMsg({ ok: false, text: "Pas de réseau pour l’instant. Tu pourras entrer le code plus tard dans Réglages." });
    } finally {
      setBusy(false);
    }
  }

  const kyaLine: Record<Step, string> = {
    name: "Mbote ! Pour que je te reconnaisse, dis-moi comment tu t’appelles.",
    country: `Enchantée${first.trim() ? `, ${first.trim()}` : ""} ! Et tu codes depuis quel pays ?`,
    class: "Ton enseignant·e t’a donné un code de classe ? Tu peux l’entrer ici.",
    mishka: "",
  };
  const field =
    "w-full rounded-xl border px-3.5 py-2.5 text-[15px] outline-none transition-shadow focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_25%,transparent)]";
  const fieldStyle = { background: "var(--bg)", borderColor: "var(--line)", color: "var(--ink)" };

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-4" style={{ background: "rgba(10,16,32,0.55)", backdropFilter: "blur(4px)" }} role="dialog" aria-modal="true" aria-labelledby="profil-titre">
      <motion.div
        initial={reduced ? false : { y: 24, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="relative w-full max-w-[480px] overflow-hidden rounded-3xl border"
        style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}
      >
        {/* progression */}
        <div className="flex gap-1.5 px-6 pt-5" aria-label={`Étape ${idx + 1} sur ${STEPS.length}`}>
          {STEPS.map((st, i) => (
            <motion.span
              key={st}
              className="h-1.5 flex-1 rounded-full"
              animate={{ background: i <= idx ? "var(--accent)" : "var(--line)" }}
              transition={{ duration: 0.4 }}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={reduced ? false : { opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? undefined : { opacity: 0, x: -30 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="px-6 pb-6 pt-4"
          >
            {step !== "mishka" ? (
              <>
                <div className="flex items-end gap-3">
                  <Mascot mood={step === "name" ? "wave" : step === "country" ? "happy" : "think"} size={72} interactive={false} />
                  <p className="m-0 mb-2 flex-1 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-[14.5px] leading-snug" style={{ background: "var(--bg)" }}>
                    {kyaLine[step]}
                  </p>
                </div>
                <h2 id="profil-titre" className="sr-only">Ton profil</h2>

                {step === "name" && (
                  <form
                    className="mt-5 flex flex-col gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (first.trim()) next();
                    }}
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-[13px] font-semibold">
                        Prénom
                        <input autoFocus required maxLength={30} className={`${field} mt-1`} style={fieldStyle} value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" />
                      </label>
                      <label className="text-[13px] font-semibold">
                        Nom
                        <input maxLength={40} className={`${field} mt-1`} style={fieldStyle} value={last} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" />
                      </label>
                    </div>
                    <div>
                      <span className="text-[13px] font-semibold">Quand je te parle, je dis…</span>
                      <div className="mt-1.5"><GenderChoice value={s.gender} onChange={s.setGender} /></div>
                    </div>
                    <button className="btn-primary mt-1 self-end" disabled={!first.trim()}>Continuer →</button>
                  </form>
                )}

                {step === "country" && (
                  <form className="mt-5 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); next(); }}>
                    <label className="text-[13px] font-semibold">
                      Pays
                      <input list="kya-pays" autoFocus maxLength={60} className={`${field} mt-1`} style={fieldStyle} value={country} onChange={(e) => setCountry(e.target.value)} autoComplete="country-name" />
                      <datalist id="kya-pays">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist>
                    </label>
                    <div className="mt-1 flex justify-between gap-2">
                      <button type="button" className="btn-ghost" onClick={() => setStep("name")}>← Retour</button>
                      <button className="btn-primary">Continuer →</button>
                    </div>
                  </form>
                )}

                {step === "class" && (
                  <form className="mt-5 flex flex-col gap-3" onSubmit={join}>
                    <label className="text-[13px] font-semibold">
                      Code de classe
                      <input
                        autoFocus
                        maxLength={16}
                        placeholder="Ex. : K7Q2XP"
                        className={`${field} mt-1 font-mono uppercase tracking-[0.2em]`}
                        style={fieldStyle}
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                      />
                    </label>
                    {classMsg && (
                      <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="m-0 text-[13.5px]" style={{ color: classMsg.ok ? "var(--good, #1a8a4a)" : "var(--bad, #c0392b)" }}>
                        {classMsg.text}
                      </motion.p>
                    )}
                    <div className="mt-1 flex flex-wrap justify-between gap-2">
                      <button type="button" className="btn-ghost" onClick={next}>Je n’ai pas de code</button>
                      <button className="btn-primary" disabled={busy || !code.trim()}>{busy ? "Je vérifie…" : "Rejoindre la classe"}</button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center text-center">
                <h2 id="profil-titre" className="m-0 text-[22px]">Tout est prêt{first.trim() ? `, ${first.trim()}` : ""} !</h2>
                <div className="mt-2 flex items-end justify-center gap-1">
                  <MishkaFigure mood="wave" size={170} reduced={reduced} />
                  <motion.div initial={reduced ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 }}>
                    <Mascot mood="clap" size={96} interactive={false} />
                  </motion.div>
                </div>
                <p className="m-0 mt-3 rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed" style={{ background: "var(--bg)" }}>
                  <b style={{ color: "var(--accent)" }}>Mishka :</b> Salut, moi c’est Mishka ! C’est moi qui ai créé <b>Kya</b>, ta
                  guide pour tout le voyage. Tu peux la personnaliser comme tu veux, sa couleur, sa tenue, dans{" "}
                  <b>son atelier</b> (Réglages → L’atelier de Kya). Allez, tu es {ready} ? 🚀
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button className="btn-ghost" onClick={() => finish("atelier")}>🎨 Voir l’atelier de Kya</button>
                  <button className="btn-primary" onClick={() => finish()}>C’est parti !</button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
