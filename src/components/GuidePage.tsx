"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cloudEnabled } from "@/lib/cloud/config";
import { Mascot } from "./Mascot";
import { VscodePresence } from "./VscodePresence";

/*
 * Le guide : comment bien utiliser l'éditeur de code du site (raccourcis), et comment travailler dans
 * VS Code avec l'extension KyaCode (installer, se connecter, travailler, ce qui est noté).
 * Les raccourcis listés ici sont ceux de CodeEditor.tsx et de vscode-extension/package.json : si tu
 * en changes un là-bas, change-le ici aussi.
 */

type Tab = "site" | "vscode";

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

type Shortcut = { keys: string[]; what: string };

const SITE_KEYS: { title: string; items: Shortcut[] }[] = [
  {
    title: "Écrire plus vite",
    items: [
      { keys: ["Ctrl", "Espace"], what: "Ouvrir les suggestions (mots du cours, blocs, tes variables)" },
      { keys: ["Tab"], what: "Accepter la suggestion choisie (Entrée marche aussi)" },
      { keys: ["↑ ↓"], what: "Choisir une suggestion dans la liste" },
      { keys: ["Échap"], what: "Fermer la liste de suggestions" },
      { keys: ["Entrée"], what: "Nouvelle ligne, déjà bien indentée (plus après « : » ou « ALORS »)" },
    ],
  },
  {
    title: "Ranger son code",
    items: [
      { keys: ["Tab"], what: "Indenter la ligne ou toutes les lignes sélectionnées" },
      { keys: ["Maj", "Tab"], what: "Désindenter" },
      { keys: ["Ctrl", "/"], what: "Mettre en commentaire (ou enlever le commentaire)" },
      { keys: ["Retour arrière"], what: "Au début d'une ligne : enlève un niveau d'indentation d'un coup" },
    ],
  },
  {
    title: "Se déplacer et corriger",
    items: [
      { keys: ["Ctrl", "Z"], what: "Annuler" },
      { keys: ["Ctrl", "Y"], what: "Rétablir (ou Ctrl+Maj+Z)" },
      { keys: ["Ctrl", "F"], what: "Chercher (et remplacer) dans ton code" },
      { keys: ["Ctrl", "D"], what: "Sélectionner aussi la prochaine fois que le mot apparaît" },
      { keys: ["Alt", "clic"], what: "Ajouter un curseur à cet endroit" },
    ],
  },
];

const VSCODE_KEYS: Shortcut[] = [
  { keys: ["Ctrl", "Entrée"], what: "Exécuter ton programme (le résultat s'affiche en bas)" },
  { keys: ["Ctrl", "Maj", "Entrée"], what: "Vérifier : le correcteur du cours valide l'exercice" },
  { keys: ["Ctrl", "Espace"], what: "Suggestions du cours (blocs SI … FINSI, POUR…)" },
  { keys: ["Ctrl", "/"], what: "Commenter / décommenter" },
  { keys: ["F8"], what: "Aller à l'erreur suivante (soulignée en rouge)" },
  { keys: ["Ctrl", "Maj", "P"], what: "Toutes les commandes : tape « KyaCode » pour les voir" },
];

function Keys({ keys, mac }: { keys: string[]; mac: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {keys.map((k, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-[12px]" style={{ color: "var(--ink-soft)" }}>+</span>}
          <kbd
            className="rounded-md border px-1.5 py-0.5 font-mono text-[12.5px]"
            style={{ background: "var(--bg)", borderColor: "var(--line)", boxShadow: "0 2px 0 var(--line)" }}
          >
            {mac ? k.replace(/^Ctrl$/, "⌘").replace(/^Alt$/, "⌥").replace(/^Maj$/, "⇧") : k}
          </kbd>
        </span>
      ))}
    </span>
  );
}

function ShortcutList({ items, mac }: { items: Shortcut[]; mac: boolean }) {
  return (
    <ul className="m-0 grid list-none gap-2 p-0">
      {items.map((s) => (
        <li key={s.what} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(170px,auto)_1fr] sm:items-center sm:gap-4">
          <Keys keys={s.keys} mac={mac} />
          <span className="text-[14.5px]">{s.what}</span>
        </li>
      ))}
    </ul>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-(--radius) border p-5 ${className}`} style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
      {children}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[36px_1fr] gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-full text-[15px] font-bold text-white" style={{ background: "var(--accent)" }}>
        {n}
      </span>
      <div className="min-w-0 pt-1">
        <h3 className="m-0 text-[16.5px]">{title}</h3>
        <div className="mt-1 text-[14.5px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>{children}</div>
      </div>
    </li>
  );
}

export function GuidePage() {
  const reduced = !!useReducedMotion();
  const [tab, setTab] = useState<Tab>("site");
  const [mac, setMac] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la plateforme n'est connue que dans le navigateur
    setMac(isMac());
    if (location.hash === "#vscode") setTab("vscode");
  }, []);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <header className="flex items-center gap-4">
        <Mascot mood={tab === "site" ? "coding" : "idea"} size={86} />
        <div>
          <h1 className="m-0 text-[28px] leading-tight">Le guide du codeur</h1>
          <p className="m-0 mt-1" style={{ color: "var(--ink-soft)" }}>
            Les raccourcis de l’éditeur du site, et comment travailler dans VS Code avec ton compte KyaCode.
          </p>
        </div>
      </header>

      <div role="tablist" className="isolate flex gap-1 self-start rounded-full border p-1" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
        {([["site", "⌨️ Dans le navigateur"], ["vscode", "💻 Dans VS Code"]] as const).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className="relative rounded-full px-4 py-1.5 text-[14px] font-semibold"
            style={{ color: tab === id ? "#fff" : "var(--ink)" }}
          >
            {tab === id && <motion.span layoutId="guide-tab" className="absolute inset-0 -z-10 rounded-full" style={{ background: "var(--accent)" }} transition={{ duration: reduced ? 0 : 0.25 }} />}
            {label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {tab === "site" ? (
          <motion.div key="site" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-5">
            <Card>
              <h2 className="m-0 mb-1 text-[19px]">Comment l’éditeur t’aide</h2>
              <ul className="m-0 grid gap-1.5 pl-5 text-[14.5px] leading-relaxed">
                <li><b>Les erreurs en direct</b> : une demi-seconde après ta dernière touche, la ligne qui pose problème est soulignée en rouge et le message s’affiche sous le code. Clique dessus pour aller à la ligne.</li>
                <li><b>Les blocs du cours</b> : tape <code>SI</code>, <code>POUR</code> ou <code>def</code> et choisis le bloc : le <code>FINSI</code> et l’indentation viennent tout seuls.</li>
                <li><b>Les parenthèses et guillemets</b> se ferment seuls ; tape le fermant, l’éditeur saute par-dessus.</li>
                <li><b>La barre de symboles</b> sous le code (pratique sur téléphone) : <code>{`( ) [ ] : = " #`}</code> en un toucher.</li>
                <li><b>Le repli</b> : la petite flèche dans la marge cache un bloc pour y voir plus clair.</li>
              </ul>
            </Card>
            {SITE_KEYS.map((g) => (
              <Card key={g.title}>
                <h2 className="m-0 mb-3 text-[17px]">{g.title}</h2>
                <ShortcutList items={g.items} mac={mac} />
              </Card>
            ))}
            <Card>
              <h2 className="m-0 mb-1 text-[17px]">📋 Les collages</h2>
              <p className="m-0 text-[14.5px] leading-relaxed">
                Tu peux coller du code <b>5 fois par 24 heures</b> dans les exercices. Chaque collage est noté dans ton parcours
                (Mishka passe te le rappeler). Le meilleur moyen d’apprendre reste de taper le code toi-même.
              </p>
            </Card>
          </motion.div>
        ) : (
          <motion.div key="vscode" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-5">
            {cloudEnabled && <VscodePresence compact />}
            <Card>
              <h2 className="m-0 mb-1 text-[19px]">Pourquoi VS Code ?</h2>
              <p className="m-0 text-[14.5px] leading-relaxed">
                Visual Studio Code est l’éditeur qu’utilisent beaucoup de développeurs. Avec l’extension KyaCode, tu y retrouves
                <b> tout le parcours</b> : les mêmes exercices, le même correcteur, Kya et Mishka. Ta progression va dans ton compte :
                ce que tu réussis dans VS Code apparaît sur le site, et inversement.
              </p>
            </Card>
            <Card>
              <ol className="m-0 grid list-none gap-5 p-0">
                <Step n={1} title="Installe VS Code">
                  Gratuit, sur <b>code.visualstudio.com</b> (Windows, Mac ou Linux). Sur un ordinateur de l’école, demande à ton
                  enseignant·e.
                </Step>
                <Step n={2} title="Installe l’extension KyaCode">
                  <a href="/telechargements/kyacode.vsix" download className="font-semibold underline" style={{ color: "var(--accent)" }}>
                    Télécharge l’extension (kyacode.vsix)
                  </a>
                  . Dans VS Code, ouvre le panneau des extensions (<Keys keys={["Ctrl", "Maj", "X"]} mac={mac} />), clique sur
                  « … » en haut, puis <b>« Installer à partir d’un VSIX… »</b> et choisis le fichier.
                </Step>
                <Step n={3} title="Ouvre KyaCode">
                  Clique sur la <b>tête de Kya</b> dans la barre de gauche de VS Code : le parcours s’affiche, chapitre par
                  chapitre, avec les mêmes verrous que sur le site.
                </Step>
                <Step n={4} title="Connecte-toi à ton compte">
                  Clique sur <b>👤 Se connecter</b> en haut du parcours. Ton navigateur s’ouvre sur KyaCode : connecte-toi comme
                  d’habitude, puis clique sur <b>« Clique ici pour retourner dans VS Code »</b> et accepte d’ouvrir Visual Studio
                  Code. C’est tout : VS Code reste connecté 90 jours.
                </Step>
                <Step n={5} title="Travaille">
                  Clique sur un exercice : le fichier s’ouvre à gauche, Kya et la mission à droite. Écris ton code, puis
                  <b> Exécuter</b> pour voir le résultat et <b>Vérifier</b> pour valider. Réussi ? Mishka te félicite et
                  l’exercice suivant s’ouvre tout seul.
                </Step>
              </ol>
            </Card>
            <Card>
              <h2 className="m-0 mb-3 text-[17px]">Les raccourcis dans VS Code</h2>
              <ShortcutList items={VSCODE_KEYS} mac={mac} />
            </Card>
            <Card>
              <h2 className="m-0 mb-1 text-[17px]">Ce qui est noté</h2>
              <ul className="m-0 grid gap-1.5 pl-5 text-[14.5px] leading-relaxed">
                <li><b>SQL</b> : tu écris ta requête dans l’éditeur, et le tableau arrive dans le panneau de Kya.</li>
                <li><b>Git</b> : tu tapes dans le terminal <b>« KyaCode Git »</b> et tu vois tes versions bouger. Rien à installer.</li>
                <li><b>Sites web, Données et Jeux</b> : ta page, tes graphiques et ton jeu s’affichent dans le panneau de Kya.</li>
                <li><b>Mes devoirs</b> : les devoirs, les examens et le défi de ta classe, avec les exercices écrits par ton prof.</li>
                <li>Les <b>collages</b> comptent comme sur le site (5 par 24 h, partagés entre le site et VS Code).</li>
                <li>Un <b>bloc de code arrivé d’un coup</b> (une suggestion d’assistant d’intelligence artificielle acceptée avec Tab) compte aussi comme un collage. Les blocs proposés par KyaCode ne comptent pas.</li>
                <li>Chaque réussite est <b>revérifiée par le serveur</b> avec le correcteur du cours.</li>
                <li>
                  <b>Tu es enseignant·e ?</b> Avec ton compte, VS Code affiche <b>« Mes élèves en direct »</b> : clique sur un
                  élève pour voir son code, puis sur le <b>+</b> à gauche d’une ligne pour lui laisser un mot. À la place du
                  parcours, tu as aussi <b>« Exercices à donner »</b> (les tiens et ceux du cours) et <b>« Devoirs donnés »</b>.
                  Le bouton ▶ te laisse essayer un exercice sans rien envoyer.
                </li>
                <li>Quand tu travailles dans VS Code, le site affiche <b>« En ce moment dans VS Code »</b> sur ton accueil.</li>
              </ul>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
