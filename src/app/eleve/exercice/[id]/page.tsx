"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { NoteReply } from "@/components/class/NoteReply";
import type { NoteReply as Reply } from "@/lib/liveNotes";
import { CodeEditor } from "@/components/CodeEditor";
import { Button, Card, Loading, Message, PageHeader, Shell, ease } from "@/components/staff/kit";
import { runCustom, textToHtml, type TestResult } from "@/lib/customExercise";
import { toast } from "@/lib/swal";

// Un exercice écrit par le ou la prof (2026-12-14). « Exécuter » tourne dans le navigateur ; « Vérifier »
// passe par le serveur, qui corrige avec les tests (y compris cachés) et enregistre la réussite.

type PublicTest = { hidden: true } | { hidden: false; call: string; expected: string };
type Exercise = { id: string; title: string; instr: string; lang: "pseudo" | "python"; starter: string; tests: PublicTest[] };
type Comment = { id: string; line: number; text: string; isNew: boolean; reply?: Reply | null };
type Work = { code: string; passed: boolean; attempts: number } | null;
const SAVE_MS = 1500;

export default function ExerciceProfPage() {
  const id = decodeURIComponent(String(useParams<{ id: string }>().id ?? ""));
  const [ex, setEx] = useState<Exercise | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [passed, setPassed] = useState(false);
  const [output, setOutput] = useState<{ text: string; error: string | null } | null>(null);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [busy, setBusy] = useState(false);
  const pasted = useRef(false);
  const dirty = useRef(false);
  const latest = useRef("");

  useEffect(() => {
    let live = true;
    void (async () => {
      const r = await fetch(`/api/exercices-profs/${encodeURIComponent(id)}`, { cache: "no-store" });
      const d = (await r.json().catch(() => ({}))) as { exercise?: Exercise; work?: Work; comments?: Comment[]; error?: string; owner?: boolean };
      if (!live) return;
      if (r.status === 401) return void window.location.assign(`/login?callbackUrl=${encodeURIComponent(`/eleve/exercice/${encodeURIComponent(id)}`)}`);
      if (!r.ok || !d.exercise) return setError(d.error ?? "Exercice introuvable.");
      setEx(d.exercise);
      setComments(d.comments ?? []);
      setCode(d.work?.code ?? d.exercise.starter);
      latest.current = d.work?.code ?? d.exercise.starter;
      setPassed(!!d.work?.passed);
    })();
    return () => {
      live = false;
    };
  }, [id]);

  // Enregistre le code (sans le corriger) peu après la frappe, pour que le ou la prof le voie en direct.
  const save = (check: boolean) =>
    fetch(`/api/exercices-profs/${encodeURIComponent(id)}/rendu`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: latest.current, check, pasted: pasted.current }),
    });
  useEffect(() => {
    if (!ex || !dirty.current) return;
    const t = setTimeout(() => void save(false), SAVE_MS);
    return () => clearTimeout(t);
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps -- seulement quand le code change

  function edit(v: string) {
    dirty.current = true;
    latest.current = v;
    setCode(v);
    setResults(null);
  }

  function run() {
    if (!ex) return;
    const r = runCustom(ex.lang, code);
    setOutput({ text: r.output, error: r.error });
  }

  async function check() {
    setBusy(true);
    const r = await save(true);
    const d = (await r.json().catch(() => ({}))) as { passed?: boolean; results?: TestResult[]; error?: string };
    setBusy(false);
    if (!r.ok) return setOutput({ text: "", error: d.error ?? "La vérification a échoué." });
    setResults(d.results ?? []);
    if (d.passed) {
      setPassed(true);
      void toast("Bravo, tous les tests passent !");
    }
  }

  if (error) return <Shell back={{ href: "/eleve/exercices", label: "Exercices de ton prof" }}><Message text={error} /></Shell>;
  if (!ex) return <Shell back={{ href: "/eleve/exercices", label: "Exercices de ton prof" }}><Loading /></Shell>;
  const okCount = results?.filter((r) => r.ok).length ?? 0;
  return (
    <Shell back={{ href: "/eleve/exercices", label: "Exercices de ton prof" }}>
      <PageHeader eyebrow="Exercice de ton prof" title={ex.title} mood={passed ? "clap" : "coding"} subtitle={passed ? "✓ Réussi : tu peux encore l’améliorer." : ex.lang === "python" ? "En Python" : "En pseudocode"} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="p-4 md:p-5">
          <div className="task-brief text-[14.5px] leading-relaxed" dangerouslySetInnerHTML={{ __html: textToHtml(ex.instr) }} />
          {ex.tests.some((t) => !t.hidden) && (
            <div className="mt-4">
              <p className="m-0 mb-1.5 text-[13px] font-semibold">Exemples</p>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {ex.tests.map((t, i) =>
                  t.hidden ? null : (
                    <li key={i} className="rounded-lg border p-2 font-mono text-[12.5px]" style={{ borderColor: "var(--line)" }}>
                      {t.call && <div style={{ color: "var(--ink-soft)" }}>{t.call}</div>}
                      <div className="whitespace-pre-wrap">→ {t.expected}</div>
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}
          {ex.tests.some((t) => t.hidden) && (
            <p className="m-0 mt-3 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
              + {ex.tests.filter((t) => t.hidden).length} test(s) caché(s) : ton programme doit marcher dans tous les cas.
            </p>
          )}
        </Card>
        <div className="flex min-w-0 flex-col gap-3">
          {comments.length > 0 && (
            <Card className="p-4">
              <h2 className="m-0 text-[15px] font-semibold">Ton prof a commenté ton travail</h2>
              <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                {comments.map((c) => (
                  <li key={c.id} className="rounded-lg border-l-4 px-3 py-2 text-[14.5px]" style={{ borderColor: c.isNew ? "var(--warn)" : "var(--accent)", background: "var(--bg-soft)" }}>
                    {c.line > 0 && <b>Ligne {c.line} : </b>}{c.text}
                    <NoteReply noteId={c.id} reply={c.reply} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <CodeEditor
            value={code}
            onChange={edit}
            lang={ex.lang}
            onPasteCode={() => {
              pasted.current = true;
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" icon="sparkle" onClick={run}>Exécuter</Button>
            <Button icon="check" disabled={busy} onClick={() => void check()}>{busy ? "Vérification…" : "Vérifier"}</Button>
          </div>
          <AnimatePresence>
            {output && (
              <motion.pre initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease }} className="m-0 whitespace-pre-wrap rounded-xl border p-3 font-mono text-[13px]" style={{ borderColor: output.error ? "var(--error)" : "var(--line)", background: "var(--bg-soft)" }}>
                {output.text || (output.error ? "" : "(rien d’affiché)")}
                {output.error && <span style={{ color: "var(--error)" }}>{output.text ? "\n" : ""}{output.error}</span>}
              </motion.pre>
            )}
          </AnimatePresence>
          {results && (
            <Card className="p-3">
              <p className="m-0 mb-2 text-[14px] font-semibold" style={{ color: okCount === results.length ? "#1E9150" : "var(--ink)" }}>
                {okCount === results.length ? "✓ Tous les tests passent !" : `${okCount} test(s) sur ${results.length} réussi(s)`}
              </p>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
                {results.map((r, i) => (
                  <li key={i} style={{ color: r.ok ? "#1E9150" : "var(--error)" }}>
                    {r.ok ? "✓" : "✗"} Test {i + 1}
                    {r.hidden ? " (caché)" : ""}
                    {!r.ok && !r.hidden && (r.error ? ` : ${r.error}` : ` : attendu « ${r.expected} », ton programme affiche « ${r.got} »`)}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </Shell>
  );
}
