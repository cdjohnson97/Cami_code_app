"use client";

// Page de départ, après une déconnexion (lib/signOut.ts y renvoie) : « Au revoir, à très bientôt »,
// dans le labo où Kya et Mishka travaillent (le bureau du bac à sable). Hors d'AppShell : pas de
// fenêtre de prénom, pas de redirection vers l'histoire.
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { useStandaloneApp } from "@/lib/standalone";
import { useWide } from "@/lib/useWide";
import { KyaDesk } from "@/components/KyaDesk";
import { Mascot } from "@/components/Mascot";

const TIPS = [
  "Relis ton dernier exercice demain matin : 5 minutes suffisent pour qu’il reste gravé.",
  "Essaie de réécrire de tête une boucle POUR : si tu y arrives, c’est que tu as compris.",
  "Ouvre le glossaire et explique un mot à voix haute, comme si tu l’apprenais à un ami.",
  "Un petit défi dans le bac à sable vaut mieux qu’une longue lecture.",
];

export default function AuRevoirPage() {
  const ready = useStandaloneApp();
  const wide = useWide();
  const reduced = !!useReducedMotion();
  const [name, setName] = useState<string | null>(null);
  const [tip, setTip] = useState(TIPS[0]);
  const [staff, setStaff] = useState<"teacher" | "admin" | "pro" | null>(null);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lu une fois, dans le navigateur seulement
      setName(sessionStorage.getItem("cami_bye_name"));
      const r = sessionStorage.getItem("cami_bye_role");
      setStaff(r === "teacher" || r === "admin" || r === "pro" ? r : null);
    } catch {}
    setTip(TIPS[Math.floor(Math.random() * TIPS.length)]);
  }, []);

  if (staff === "pro") return <ProBye />;
  if (staff) return <StaffBye name={name} admin={staff === "admin"} reduced={reduced} />;
  return (
    <main className="min-h-dvh px-4 py-8 md:px-8" style={{ background: "var(--bg)", color: "var(--ink)" }}>
      <div className="mx-auto flex max-w-[980px] flex-col gap-6">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <motion.span
            className="inline-block text-[44px]"
            animate={reduced ? undefined : { rotate: [0, 18, -8, 18, 0] }}
            transition={{ duration: 1.6, delay: 0.6, repeat: Infinity, repeatDelay: 3 }}
            aria-hidden="true"
          >
            👋
          </motion.span>
          <h1 className="m-0 mt-2 text-[clamp(28px,4.5vw,46px)] leading-[1.1]">
            Au revoir{name ? `, ${name}` : ""} !
          </h1>
          <p className="m-0 mt-2 text-[clamp(16px,2vw,19px)]" style={{ color: "var(--ink-soft)" }}>
            À très bientôt… et n’oublie pas de réviser 📚
          </p>
        </motion.div>

        <motion.div
          initial={reduced ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.25, duration: 0.6 }}
          className="overflow-hidden rounded-(--radius) border"
          style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
        >
          {ready && <KyaDesk event={null} wide={wide} />}
          {!ready && <div className="h-[300px]" />}
        </motion.div>

        <motion.div
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="mx-auto w-full max-w-[560px] rounded-2xl border px-5 py-4"
          style={{ background: "color-mix(in srgb, var(--accent) 7%, var(--paper))", borderColor: "color-mix(in srgb, var(--accent) 22%, var(--line))" }}
        >
          <b className="block text-[13px]" style={{ color: "var(--accent)" }}>💡 Pour réviser d’ici là</b>
          <p className="m-0 mt-1 text-[14.5px] leading-relaxed">{tip}</p>
        </motion.div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/login" className="btn-primary no-underline">🔑 Me reconnecter</Link>
          <Link href="/" className="btn-ghost no-underline">Continuer sans compte</Link>
        </div>
      </div>
    </main>
  );
}

/** Départ d'un·e prof ou d'un·e admin : sobre, sans conseil de révision ni « continuer sans compte ». */
function StaffBye({ name, admin, reduced }: { name: string | null; admin: boolean; reduced: boolean }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10" style={{ background: "var(--bg)", color: "var(--ink)" }}>
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[520px] rounded-(--radius) border p-7 text-center"
        style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
      >
        <div className="mx-auto w-fit">
          <Mascot size={96} mood="wave" />
        </div>
        <h1 className="m-0 mt-3 text-[clamp(26px,4vw,36px)] leading-tight">À bientôt{name ? `, ${name}` : ""} !</h1>
        <p className="m-0 mt-2 text-[15.5px]" style={{ color: "var(--ink-soft)" }}>
          {admin
            ? "Tu es bien déconnecté·e de l’espace admin."
            : "Tu es bien déconnecté·e. Tes élèves continuent d’avancer : leur activité, leurs devoirs et leurs messages t’attendront à ta prochaine connexion."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/login" className="btn-primary no-underline">🔑 Me reconnecter</Link>
        </div>
      </motion.div>
    </main>
  );
}

/** Départ de KyaCode Pro : on vouvoie, et on revient dans cet espace. */
function ProBye() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col justify-center px-5 py-10" style={{ color: "var(--ink)" }}>
      <h1 className="m-0 text-[clamp(30px,5vw,44px)] leading-tight">À bientôt !</h1>
      <p className="m-0 mt-3 text-[17px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>Vous êtes déconnecté de KyaCode Pro. Votre progression est enregistrée dans votre compte.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/login?callbackUrl=/pro" className="btn-primary no-underline">Me reconnecter</Link>
        <Link href="/" className="btn-ghost no-underline">Retour à l’accueil</Link>
      </div>
    </main>
  );
}
