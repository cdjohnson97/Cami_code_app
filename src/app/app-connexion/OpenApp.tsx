"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Mascot } from "@/components/Mascot";
import { useStandaloneApp } from "@/lib/standalone";

type Props = { state: "ready"; href: string } | { state: "disabled" | "bad-return"; href?: undefined };

export default function OpenApp({ state, href }: Props) {
  useStandaloneApp();
  // Retour vers le logiciel KyaCode (PC, Android) ou vers l'extension VS Code.
  const appli = href?.startsWith("kyacode:") ? "KyaCode" : "VS Code";
  // Ouvre l'appli tout de suite ; le bouton reste là si le navigateur a bloqué l'ouverture (Chrome le fait souvent
  // quand aucun clic n'a eu lieu sur la page).
  useEffect(() => {
    if (href) window.location.href = href;
  }, [href]);

  const text =
    state === "ready"
      ? `C’est bon, tu es connecté·e ! Touche le bouton pour revenir dans ${appli}. Si ton navigateur demande s’il peut ouvrir ${appli === "VS Code" ? "Visual Studio Code" : "KyaCode"}, accepte.`
      : state === "disabled"
        ? "Les comptes ne sont pas activés sur ce serveur KyaCode."
        : "Ce lien de connexion n’est pas valide. Relance « Se connecter » depuis l’extension KyaCode de VS Code.";

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-5 px-6 text-center" style={{ background: "var(--bg)", color: "var(--ink)" }}>
      <Mascot size={120} mood={state === "ready" ? "happy" : "think"} />
      <p className="max-w-md text-[17px] leading-relaxed">{text}</p>
      {href && (
        <a href={href} className="flex flex-col items-center rounded-[14px] px-6 py-3.5 font-semibold text-white shadow-lg" style={{ background: "var(--accent)" }}>
          <span className="text-[17px]">👉 Clique ici pour retourner dans {appli}</span>
          <span className="text-[13px] font-normal opacity-85">et finir ta connexion à KyaCode</span>
        </a>
      )}
      <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
        Tu peux fermer cet onglet ensuite. <Link href="/guide" className="underline">Comment travailler dans VS Code</Link> · <Link href="/" className="underline">Aller sur KyaCode</Link>
      </p>
    </main>
  );
}
