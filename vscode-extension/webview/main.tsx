// Le panneau de Kya dans VS Code : les vrais personnages du site (Kya en 3D, Mishka en 3D), la mission,
// les indices, les résultats, la fenêtre « Bravo » qui mène à l'exercice suivant, et Mishka qui arrive
// à chaque collage. Assemblé par build.mjs (React + three) ; parle à l'extension par postMessage.
import "./style.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "framer-motion";
import { Mascot } from "@/components/Mascot";
import { Confetti } from "@/components/Confetti";
import Mishka3D, { type MishkaMood } from "@/components/mishka/Mishka3D";
import { MISHKA_STILL } from "@/lib/mishkaAssets";
import { DEFAULT_MISHKA_LOOK, type MishkaLook } from "@/lib/mishka";
import type { KyaLook } from "@/lib/kyaLook";
import type { MascotMood } from "@/lib/types";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import { useAppStore } from "@/store/useAppStore";
import type { FromPanel, PanelExercise, Person, ToPanel } from "../src/protocol";

declare function acquireVsCodeApi(): { postMessage(m: FromPanel): void };
const vscode = acquireVsCodeApi();
const send = (m: FromPanel) => vscode.postMessage(m);

// Le thème de VS Code (classe posée sur <body>) devient celui du site, pour les couleurs de Kya.
const isDark = () => !document.body.classList.contains("vscode-light");
function subscribeTheme(cb: () => void) {
  const o = new MutationObserver(cb);
  o.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  return () => o.disconnect();
}
const syncTheme = () => useAppStore.setState({ theme: isDark() ? "dark" : "light" });

const NEXT_DELAY = 3; // secondes avant d'ouvrir l'exercice suivant
const SLEEP_AFTER = 60_000;

type Result = Extract<ToPanel, { type: "result" }>;
type Pass = Extract<ToPanel, { type: "pass" }>;
type MishkaVisit = { text: string; stern: boolean; key: number; quota?: { left: number; limit: number } };

const KYA_SAYS: Record<string, string> = {
  start: "Lis la mission, écris ton code à gauche, puis « Exécuter » (Ctrl+Entrée) et « Vérifier » (Ctrl+Maj+Entrée).",
  done: "Tu as déjà réussi cet exercice. Tu peux le refaire pour t’entraîner !",
  typing: "Je te regarde coder… vas-y !",
  run: "Voilà ce que ton programme affiche. Quand tu es prêt·e, touche « Vérifier ».",
  error: "Oups, le programme s’arrête. Regarde la ligne indiquée, on va trouver ensemble !",
  fail: "Pas encore ! Lis le message, corrige, et réessaie : c’est comme ça qu’on apprend.",
  hint: "Voici un indice. Essaie d’abord avec ça !",
  sleep: "Zzz… Touche une ligne de code pour me réveiller.",
  pass: "Bravo, c’est validé ! 🌟",
};

function Face({ name, photo }: Person) {
  return photo ? <img className="face" src={photo} alt="" /> : <span className="face" aria-hidden>{name.trim()[0]?.toUpperCase() ?? "?"}</span>;
}

type TeacherNote = Extract<ToPanel, { type: "note" }>["note"];

function App() {
  const reduced = useReducedMotion() ?? false;
  const dark = useSyncExternalStore(subscribeTheme, isDark);
  const [ex, setEx] = useState<PanelExercise | null>(null);
  const [me, setMe] = useState<Person | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [mood, setMood] = useState<MascotMood>("wave");
  const [says, setSays] = useState(KYA_SAYS.start);
  const [hints, setHints] = useState(0);
  const [notes, setNotes] = useState<TeacherNote[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [pass, setPass] = useState<Pass | null>(null);
  const [confetti, setConfetti] = useState(0);
  const [mishka, setMishka] = useState<MishkaVisit | null>(null);
  const [mishkaLook, setMishkaLook] = useState<MishkaLook>(DEFAULT_MISHKA_LOOK);
  const sleepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    syncTheme();
  }, [dark]);

  // Kya s'endort quand rien ne se passe.
  const wake = (m: MascotMood, text: string) => {
    setMood(m);
    setSays(text);
    clearTimeout(sleepTimer.current);
    sleepTimer.current = setTimeout(() => {
      setMood("sleep");
      setSays(KYA_SAYS.sleep);
    }, SLEEP_AFTER);
  };

  useEffect(() => {
    const onMessage = (e: MessageEvent<ToPanel>) => {
      const m = e.data;
      if (m.type === "exercise") {
        setEx(m.exercise);
        setSignedIn(m.signedIn);
        setMe(m.me);
        setHints(0);
        setResult(null);
        setPass(null);
        setSoundEnabled(m.sound);
        if (m.kyaLook) useAppStore.setState({ kyaLook: m.kyaLook as KyaLook });
        if (m.mishkaLook) setMishkaLook(m.mishkaLook as MishkaLook);
        wake("wave", m.exercise.done ? KYA_SAYS.done : KYA_SAYS.start);
      } else if (m.type === "typing") {
        wake("coding", KYA_SAYS.typing);
      } else if (m.type === "result") {
        setResult(m);
        if (m.kind === "run") wake("happy", KYA_SAYS.run);
        else {
          wake("curious", m.kind === "error" ? KYA_SAYS.error : KYA_SAYS.fail);
          sfx.oops();
        }
      } else if (m.type === "pass") {
        setResult(null);
        setPass(m);
        setConfetti((n) => n + 1);
        sfx.success();
        wake(m.chapterDone ? "clap" : "victory", KYA_SAYS.pass);
        setEx((cur) => (cur ? { ...cur, done: true } : cur));
      } else if (m.type === "note") {
        setNotes((cur) => (cur.some((n) => n.id === m.note.id) ? cur : [...cur, m.note]));
        wake("wave", `${m.note.teacher} t’a laissé un mot sur ton code 👇`);
        sfx.pop();
      } else if (m.type === "noteDone") {
        setNotes((cur) => cur.filter((n) => n.id !== m.id));
      } else if (m.type === "mishka") {
        setMishka({ text: m.text, stern: m.stern, quota: m.quota, key: Date.now() });
        if (m.stern) sfx.oops();
        else sfx.pop();
      }
    };
    window.addEventListener("message", onMessage);
    send({ type: "ready" });
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mishka) return;
    const t = setTimeout(() => setMishka(null), 9000);
    return () => clearTimeout(t);
  }, [mishka]);

  if (!ex) return <p className="note">Ouvre un exercice dans le parcours KyaCode.</p>;

  const showHint = () => {
    setHints((h) => h + 1);
    wake("idea", KYA_SAYS.hint);
  };

  return (
    <MotionConfig reducedMotion="user">
      {me && (
        <div className="me">
          <Face {...me} /> <span>{me.name}</span>
        </div>
      )}
      <div className="stage">
        <Mascot mood={mood} size={150} variant="3d" interactive wander={false} lively={mood === "wave"} />
        <AnimatePresence mode="wait">
          <motion.div key={says} className="bubble" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
            {says}
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {notes.map((n) => (
          <motion.div key={n.id} className="teacher-note" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}>
            <b className="me"><Face name={n.teacher} photo={n.photo} /> {n.teacher}</b>
            <span className="where">« {n.exercise} », ligne {n.line}</span>
            <p>{n.text}</p>
            <div className="row">
              <button className="sec" onClick={() => send({ type: "noteShow", id: n.id })}>👀 Voir la ligne</button>
              <button onClick={() => send({ type: "noteSeen", id: n.id })}>Compris !</button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      <p className="chap">{ex.chapter} · {ex.lang === "pseudo" ? "pseudocode" : "Python"}{ex.done ? " · ✓ réussi" : ""}</p>
      <h1>{ex.title}</h1>
      <div dangerouslySetInnerHTML={{ __html: ex.instr }} />

      <div className="bar">
        <button onClick={() => send({ type: "run" })}>▶ Exécuter</button>
        <button onClick={() => send({ type: "check" })}>✓ Vérifier</button>
        {hints < ex.hints.length && <button className="sec" onClick={showHint}>💡 Un indice ({ex.hints.length - hints})</button>}
        <button className="sec" onClick={() => send({ type: "reset" })}>↺ Énoncé de départ</button>
      </div>

      {result?.message && <div className="verdict">❌ {result.message}</div>}
      {result?.error && <pre className="err">⚠ {result.error}</pre>}
      {result?.output && <pre>{result.output.length ? result.output.join("\n") : "(pas de sortie)"}</pre>}

      {hints > 0 && (
        <ul>
          {ex.hints.slice(0, hints).map((h, i) => (
            <li key={i}><b>Indice {i + 1}.</b> {h.includes("\n") ? <pre>{h}</pre> : h}</li>
          ))}
        </ul>
      )}

      <p className="note">
        {signedIn ? "Ta progression est synchronisée avec ton compte KyaCode." : <>Sans compte, ta progression reste sur cet ordinateur. <a onClick={() => send({ type: "signIn" })}>Se connecter</a></>}
      </p>
      <p className="note">Un assistant d’intelligence artificielle dans VS Code ? Essaie d’abord sans lui : c’est toi qui dois apprendre.</p>

      <Confetti token={confetti} />
      <AnimatePresence>{pass && <PassWindow key="pass" pass={pass} reduced={reduced} look={mishkaLook} dark={dark} onStay={() => setPass(null)} />}</AnimatePresence>
      <AnimatePresence>{mishka && !pass && <MishkaVisitor key={mishka.key} visit={mishka} look={mishkaLook} reduced={reduced} dark={dark} />}</AnimatePresence>
    </MotionConfig>
  );
}

/** « Bravo ! » puis l'exercice suivant s'ouvre tout seul, sauf si l'élève choisit de rester. */
function PassWindow({ pass, reduced, look, dark, onStay }: { pass: Pass; reduced: boolean; look: MishkaLook; dark: boolean; onStay: () => void }) {
  const next = pass.next;
  const [failed, setFailed] = useState(false);
  const [mood, setMood] = useState<MishkaMood>(pass.chapterDone ? "cheer" : "clap");
  useEffect(() => {
    const t = setTimeout(() => setMood("talk"), 1800);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!next) return;
    const t = setTimeout(() => send({ type: "next", id: next.id }), NEXT_DELAY * 1000);
    return () => clearTimeout(t);
  }, [next]);
  return (
    <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div
        className="win"
        role="dialog"
        aria-label="Exercice réussi"
        initial={{ scale: 0.7, y: 30 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 16 }}
      >
        <div className="win-mishka">
          {failed || reduced ? (
            <img src={MISHKA_STILL} alt="" style={{ height: 170, width: 120, objectFit: "contain" }} />
          ) : (
            <Mishka3D look={look} mood={mood} size={180} reduced={reduced} dark={dark} onError={() => setFailed(true)} />
          )}
        </div>
        <p className="who">Mishka</p>
        <h2>{pass.chapterDone ? "Chapitre terminé ! 🎉" : "Exercice réussi ! 🌟"}</h2>
        <p>{pass.chapterDone ? `Tu as fini « ${pass.chapterDone} ».` : pass.message}</p>
        {next ? (
          <>
            <motion.div
              className="countdown"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: reduced ? 0 : NEXT_DELAY, ease: "linear" }}
            />
            <p className="note">Prochain exercice : « {next.title} »</p>
            <div className="bar" style={{ justifyContent: "center" }}>
              <button onClick={() => send({ type: "next", id: next.id })}>Exercice suivant →</button>
              <button className="sec" onClick={onStay}>Rester ici</button>
            </div>
          </>
        ) : (
          <div className="bar" style={{ justifyContent: "center" }}>
            <button onClick={onStay}>Fermer</button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

/** Mishka entre en marchant, dit son message, et repart. */
function MishkaVisitor({ visit, look, reduced, dark }: { visit: MishkaVisit; look: MishkaLook; reduced: boolean; dark: boolean }) {
  const [mood, setMood] = useState<MishkaMood>("walk");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMood("talk"), reduced ? 0 : 1100);
    return () => clearTimeout(t);
  }, [reduced]);
  return (
    <motion.div
      className="mishka"
      initial={{ x: 260 }}
      animate={{ x: 0 }}
      exit={{ x: 260, opacity: 0 }}
      transition={{ duration: reduced ? 0 : 1.1, ease: "easeOut" }}
    >
      <motion.div className={`say${visit.stern ? " stern" : ""}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduced ? 0 : 1 }}>
        <b>Mishka</b>
        {visit.text}
        {visit.quota && (
          <div className="quota" aria-label={`${visit.quota.left} collages restants sur ${visit.quota.limit}`}>
            <div className="quota-track">
              <motion.div
                className="quota-fill"
                initial={{ scaleX: Math.min(1, (visit.quota.left + 1) / visit.quota.limit) }}
                animate={{ scaleX: visit.quota.left / visit.quota.limit }}
                transition={{ delay: reduced ? 0 : 1.4, duration: reduced ? 0 : 0.8 }}
              />
            </div>
            <span>{visit.quota.left} / {visit.quota.limit} collages restants</span>
          </div>
        )}
      </motion.div>
      {failed || reduced ? (
        <img src={MISHKA_STILL} alt="" style={{ height: 200, width: 140, objectFit: "contain" }} />
      ) : (
        <Mishka3D look={look} mood={mood} size={220} reduced={reduced} dark={dark} facing={-1} onError={() => setFailed(true)} />
      )}
    </motion.div>
  );
}

syncTheme();
createRoot(document.getElementById("root")!).render(<App />);
