"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Mascot } from "@/components/Mascot";
import { Shell } from "@/app/admin/ui";
import { cloudEnabled } from "@/lib/cloud/config";
import { classJoinPath, loginUrlFor } from "@/lib/classJoin";
import { swal } from "@/lib/swal";
import type { MascotMood } from "@/lib/types";

// Page ouverte par le QR code d'une classe : /rejoindre?code=ABC123.
// Pas connecté·e → /login, qui ramène ici. Connecté·e → POST /api/classes { action: "join" }.
// Le serveur relit le rôle en base : seul un compte élève peut rejoindre une classe.

type State =
  | { kind: "loading" }
  | { kind: "redirecting" }
  | { kind: "no-code" }
  | { kind: "disabled" }
  | { kind: "not-student" }
  | { kind: "kept"; current: string }
  | { kind: "joined"; name: string; alreadyMember: boolean }
  | { kind: "error"; message: string };

type ClassInfo = { id: string; code: string; name: string };

export default function RejoindrePage() {
  const [state, setState] = useState<State>({ kind: "loading" });
  // En développement, React monte deux fois les effets : sans ce garde-fou, la deuxième
  // inscription répondrait « déjà membre » et afficherait le mauvais message.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const code = (new URLSearchParams(window.location.search).get("code") ?? "").trim().toUpperCase();

    function toLogin() {
      setState({ kind: "redirecting" });
      window.location.replace(loginUrlFor(classJoinPath(code)));
    }

    async function run() {
      if (!code) return setState({ kind: "no-code" });
      if (!cloudEnabled) return setState({ kind: "disabled" });

      // Qui est connecté·e, et dans quelle classe ?
      const meRes = await fetch("/api/classes");
      if (meRes.status === 401) return toLogin();
      if (!meRes.ok) return setState({ kind: "error", message: "Impossible de vérifier ton compte. Réessaie dans un instant." });
      const me = (await meRes.json()) as { class?: ClassInfo | null; classes?: unknown[] };
      // Enseignant·e ou admin : la réponse liste des classes. Le serveur refuserait de toute façon.
      if (Array.isArray(me.classes)) return setState({ kind: "not-student" });

      if (me.class && me.class.code !== code) {
        const answer = await swal({
          icon: "question",
          title: "Changer de classe ?",
          text: `Tu fais déjà partie de la classe « ${me.class.name} ». Rejoindre la classe du code ${code} à la place ?`,
          showCancelButton: true,
          confirmButtonText: "Changer de classe",
          cancelButtonText: "Rester",
          reverseButtons: true,
        });
        if (!answer.isConfirmed) return setState({ kind: "kept", current: me.class.name });
      }

      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", code }),
      });
      if (res.status === 401) return toLogin();
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        alreadyMember?: boolean;
        class?: ClassInfo;
      };
      if (!res.ok || !data.class) {
        return setState({ kind: "error", message: data.error ?? "Impossible de rejoindre cette classe." });
      }
      setState({ kind: "joined", name: data.class.name, alreadyMember: !!data.alreadyMember });
    }

    run().catch(() =>
      setState({ kind: "error", message: "Le serveur ne répond pas. Vérifie ta connexion et réessaie." }),
    );
  }, []);

  let mood: MascotMood = "think";
  let title = "Un instant…";
  let text = "Kya vérifie ton invitation.";
  let actions: { href: string; label: string; primary?: boolean }[] = [];

  switch (state.kind) {
    case "redirecting":
      text = "Connecte-toi d’abord : tu reviendras ici juste après.";
      break;
    case "no-code":
      mood = "curious";
      title = "Code manquant";
      text = "Ce lien ne contient pas de code de classe. Demande le code à 6 caractères à ton enseignant·e et saisis-le dans tes réglages.";
      actions = [{ href: "/reglages", label: "Ouvrir les réglages", primary: true }];
      break;
    case "disabled":
      mood = "curious";
      title = "Comptes non activés";
      text = "Les classes demandent un compte, et les comptes ne sont pas activés sur ce site.";
      actions = [{ href: "/", label: "Découvrir le parcours", primary: true }];
      break;
    case "not-student":
      mood = "wink";
      title = "Ce lien est pour les élèves";
      text = "Ton compte est un compte enseignant·e : tu ne peux pas rejoindre une classe comme élève. Montre ce QR code à tes élèves.";
      actions = [{ href: "/enseignant", label: "Espace enseignant", primary: true }];
      break;
    case "kept":
      mood = "happy";
      title = "Rien n’a changé";
      text = `Tu restes dans la classe « ${state.current} ».`;
      actions = [{ href: "/eleve", label: "Mon espace élève", primary: true }];
      break;
    case "joined":
      mood = "clap";
      title = state.alreadyMember ? "Tu es déjà dans cette classe" : "Bienvenue dans la classe !";
      text = state.alreadyMember
        ? `Tu fais déjà partie de la classe « ${state.name} ».`
        : `Tu as rejoint la classe « ${state.name} ». Ton enseignant·e peut maintenant suivre ta progression.`;
      actions = [
        { href: "/eleve", label: "Mon espace élève", primary: true },
        { href: "/", label: "Continuer le parcours" },
      ];
      break;
    case "error":
      mood = "crossed";
      title = "Impossible de rejoindre la classe";
      text = state.message;
      actions = [
        { href: "/reglages", label: "Saisir un autre code", primary: true },
        { href: "/", label: "Retour à l’accueil" },
      ];
      break;
  }

  return (
    <Shell>
      <motion.div
        key={state.kind}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-[460px] mx-auto flex flex-col items-center text-center"
      >
        <Mascot mood={mood} size={72} className="mb-3" />
        <h1 className="text-2xl font-bold mb-2" style={{ color: "var(--ink)" }} role={state.kind === "error" ? "alert" : undefined}>
          {title}
        </h1>
        <p className="text-[14.5px] mb-6" style={{ color: "var(--ink-soft)" }} aria-live="polite">
          {text}
        </p>
        {actions.length > 0 && (
          <div className="flex flex-wrap justify-center gap-3">
            {actions.map((a) => (
              <Link key={a.href} href={a.href} className={a.primary ? "btn-primary btn-sm" : "btn-ghost btn-sm"}>
                {a.label}
              </Link>
            ))}
          </div>
        )}
      </motion.div>
    </Shell>
  );
}
