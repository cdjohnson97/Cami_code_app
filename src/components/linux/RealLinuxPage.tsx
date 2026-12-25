"use client";

import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { Terminal as Screen } from "@xterm/xterm";
import { COMPUTER, download, DOWNLOAD_MB, start, toBytes, wakeUp, type Machine } from "@/lib/linux/machine";
import { ouvrirPageConnexion } from "@/lib/authClient";
import { cloudEnabled } from "@/lib/cloud/config";
import { pontNatif } from "@/lib/plateforme";
import { useAuthStore } from "@/store/useAuthStore";
import { AppLink } from "../AppLink";
import { Mascot } from "../Mascot";
import { card, cardStyle, soft } from "../parts/PartKit";

const watchScreen = (f: () => void) => {
  const m = matchMedia(COMPUTER);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
};

/** L'atelier libre : un vrai petit Linux dans la page, sans mission ni correction. Sur ordinateur seulement. */
export function RealLinuxPage() {
  const computer = useSyncExternalStore(watchScreen, () => matchMedia(COMPUTER).matches, () => false);
  const [on, setOn] = useState(false);
  const app = pontNatif();
  const signedIn = useAuthStore((s) => !!s.user);
  const loading = useAuthStore((s) => s.authLoading);
  return (
    <div className="grid grid-cols-1 gap-5">
      <header>
        <h1 className="m-0 text-[28px] leading-tight">Un vrai Linux, rien qu’à toi</h1>
        <p className="m-0 mt-1" style={soft}>Pas de mission, pas de correction. Essaie tout ce que tu veux : tu ne peux rien casser.</p>
      </header>
      {app ? (
        <Notice text="L’atelier s’ouvre dans le navigateur de ton ordinateur, sur le site de KyaCode.">
          {app.plateforme === "electron" && <button type="button" className="btn-primary" onClick={() => void app.ouvrirExterne(`${app.serveur}/vrai-linux`)}>Ouvrir l’atelier</button>}
        </Notice>
      ) : on ? (
        <Computer />
      ) : computer ? (
        <Notice text={`Un petit ordinateur va s’allumer dans cette page. Il faut télécharger environ ${DOWNLOAD_MB} Mo la première fois.`}>
          <button type="button" className="btn-primary" onClick={() => setOn(true)}>Allumer le vrai Linux</button>
        </Notice>
      ) : (
        <Notice text="Un vrai Linux demande un écran large, un clavier et beaucoup de mémoire. Reviens ici depuis un ordinateur. En attendant, les missions marchent très bien sur ton téléphone." />
      )}
      <section className={`${card} p-4 text-[15px] leading-relaxed`} style={cardStyle}>
        <h2 className="m-0 text-[17px]">Ce qui change par rapport aux missions</h2>
        <ul className="m-0 mt-2 grid list-disc gap-2 pl-5">
          <li>C’est Alpine, un Linux tout petit. Les fichiers, les droits, les comptes et les programmes en marche se manipulent comme sur Ubuntu.</li>
          <li><code>git</code> est déjà là. Pour ajouter un programme, l’installateur s’appelle <code>apk</code> : <code>sudo apk add sqlite</code>. Compte environ une minute : cet ordinateur imité calcule lentement.</li>
          <li>
            Internet passe par un relais de KyaCode : tu peux lire et télécharger sur des sites utiles pour apprendre (GitHub, GitLab, Wikipédia, Alpine), pas ailleurs, et rien envoyer. N’y tape jamais de mot de passe.
            {cloudEnabled && !loading && !signedIn && !app && (
              <> Il faut un compte. <button type="button" className="cursor-pointer border-0 bg-transparent p-0 underline" style={{ color: "var(--accent)" }} onClick={() => void ouvrirPageConnexion("/vrai-linux")}>Se connecter</button></>
            )}
          </li>
          <li><code>ssh</code>, <code>docker</code> et la mise en ligne n’y marchent pas. Entraîne-toi avec eux dans les missions.</li>
          <li>Rien n’est enregistré. Quand tu quittes la page, tout repart à neuf.</li>
        </ul>
        <p className="m-0 mt-3 text-[13.5px]" style={soft}>
          Fait avec des logiciels libres : v86, Linux et Alpine. <a href="/atelier-linux/LICENCES.txt" target="_blank" rel="noreferrer">Licences et code source</a>
        </p>
      </section>
      <AppLink to="linux" className="justify-self-start text-[15px]">Retourner aux missions Linux</AppLink>
    </div>
  );
}

function Notice({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <section className={`${card} flex flex-col items-center gap-4 px-6 py-8 text-center`} style={cardStyle}>
      <Mascot mood="wave" size={72} />
      <p className="m-0 max-w-[52ch] text-[15.5px]">{text}</p>
      {children}
    </section>
  );
}

type Phase = "download" | "start" | "on" | "error";

function Computer() {
  const box = useRef<HTMLDivElement>(null);
  const again = useRef<() => Promise<void>>(async () => {});
  const [phase, setPhase] = useState<Phase>("download");
  const [part, setPart] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    let vm: Machine | undefined;
    let screen: Screen | undefined;
    let timer = 0;
    (async () => {
      const [state, { Terminal }, { FitAddon }] = await Promise.all([download((p) => !stop.signal.aborted && setPart(p), stop.signal), import("@xterm/xterm"), import("@xterm/addon-fit")]);
      if (stop.signal.aborted) return;
      setPhase("start");
      vm = await start(state);
      if (stop.signal.aborted) return void vm.destroy();
      const machine = vm;
      const css = getComputedStyle(document.documentElement);
      const color = (name: string) => css.getPropertyValue(name).trim();
      const term = (screen = new Terminal({
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 14,
        cursorBlink: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        screenReaderMode: true,
        theme: { background: color("--editor-bg"), foreground: color("--editor-ink"), cursor: color("--editor-ink") },
      }));
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(box.current!);
      fit.fit();
      term.attachCustomKeyEventHandler((e) => {
        if (e.key === "Tab" && e.shiftKey) return false; // sortir du terminal au clavier
        if (e.ctrlKey && !e.altKey && e.key === "c" && term.hasSelection()) return false; // copier
        return !(e.ctrlKey && !e.altKey && e.key === "v"); // coller
      });
      term.onData((text) => machine.serial0_send(toBytes(text)));
      // Les octets arrivent un par un : on les écrit par paquets.
      let bytes: number[] = [];
      machine.add_listener("serial0-output-byte", (b) => bytes.push(b));
      timer = window.setInterval(() => {
        if (bytes.length) term.write(Uint8Array.from(bytes));
        bytes = [];
      }, 16);
      const wake = async () => {
        await machine.run();
        machine.serial0_send(toBytes(wakeUp(Date.now() / 1000, term.rows, term.cols)));
      };
      let busy = false;
      again.current = async () => {
        if (busy) return;
        busy = true;
        await machine.stop(); // jamais de retour en arrière pendant qu'il travaille
        await machine.restore_state(state);
        bytes = [];
        term.reset();
        await wake();
        term.focus();
        busy = false;
      };
      await wake();
      if (stop.signal.aborted) return;
      flushSync(() => setPhase("on")); // le terminal doit être visible pour recevoir le clavier
      term.focus();
    })().catch(() => !stop.signal.aborted && setPhase("error"));
    return () => {
      stop.abort();
      clearInterval(timer);
      screen?.dispose();
      void vm?.destroy();
    };
  }, [attempt]);

  if (phase === "error")
    return (
      <Notice text="Le vrai Linux n’a pas pu s’allumer. Vérifie ta connexion, puis réessaie.">
        <button type="button" className="btn-primary" onClick={() => { setPart(0); setPhase("download"); setAttempt(attempt + 1); }}>Réessayer</button>
      </Notice>
    );
  return (
    <section aria-label="Le vrai Linux" className="min-w-0">
      {phase !== "on" && (
        <div className={`${card} p-5`} style={cardStyle} role="status">
          <p className="m-0 text-[15px]">{phase === "download" ? "Téléchargement du petit Linux…" : "Il s’allume…"}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full" style={{ background: "var(--accent-soft)" }}>
            <div className="h-full origin-left rounded-full" style={{ background: "var(--accent)", transform: `scaleX(${phase === "download" ? part : 1})` }} />
          </div>
        </div>
      )}
      <div data-code-editor="" className={phase === "on" ? "overflow-x-auto rounded-[12px] border p-3" : "h-0 overflow-hidden px-3"} style={{ background: "var(--editor-bg)", borderColor: "var(--editor-line)" }}>
        <div ref={box} className="h-[440px]" />
      </div>
      {phase === "on" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-[13.5px]" style={soft}>Tape <code>aide</code> pour des idées. Maj+Tab : sortir du terminal.</p>
          <button type="button" className="btn-ghost" onClick={() => void again.current()}>Repartir à neuf</button>
        </div>
      )}
    </section>
  );
}
