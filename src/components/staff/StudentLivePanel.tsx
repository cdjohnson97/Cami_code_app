"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { NOTE_MAX, type NoteReply } from "@/lib/liveNotes";
import type { LiveCard } from "@/lib/classLive";
import { alertError, toast } from "@/lib/swal";
import { Avatar, Button, ease } from "./kit";
import { Icon } from "./icons";

// Le code d'un élève en direct (lecture seule), relu toutes les 3 s, et les commentaires de
// l'enseignant·e : un clic sur une ligne ouvre un champ, l'élève reçoit le commentaire dans une bulle
// de Kya (site et VS Code) et le prof voit « lu » quand il ou elle a cliqué sur « Compris ! ».

const REFRESH_MS = 3_000;

type Note = { id: string; line: number; text: string; createdAt: number; readAt: number | null; reply?: NoteReply | null };
type Data = {
  card: LiveCard;
  exercise: { id: string; title: string; chapter: string; instr: string; lang: string; starter: string } | null;
  code: string | null;
  notes: Note[];
  /** Les mots sur tout l'exercice (ligne 0). */
  general?: Note[];
};

/** La réponse de l'élève sous un commentaire. Pour continuer, le ou la prof clique de nouveau sur la ligne. */
function Reply({ name, reply }: { name: string; reply?: NoteReply | null }) {
  if (!reply) return null;
  return (
    <p className="m-0 mt-1.5 whitespace-pre-wrap break-words rounded-md px-2.5 py-1.5" style={{ background: "var(--accent-soft)" }}>
      <b>{name} :</b> {reply.text}
    </p>
  );
}

export function StudentLivePanel({ classId, studentId, exerciseId, onClose }: { classId: string; studentId: string; exerciseId?: string; onClose: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [line, setLine] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [overall, setOverall] = useState("");
  const [sending, setSending] = useState(false);
  const [showInstr, setShowInstr] = useState(false);
  const url = `/api/classes/${classId}/live/${studentId}${exerciseId ? `?exercice=${encodeURIComponent(exerciseId)}` : ""}`;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Le parent recrée onClose à chaque rendu (son horloge tourne chaque seconde) : on le garde dans une référence.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  const load = useCallback(async () => {
    if (document.hidden) return;
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as Data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [url]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- premier chargement depuis l'API
    void load();
    const t = window.setInterval(load, REFRESH_MS);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [load]);

  useEffect(() => {
    if (line !== null) inputRef.current?.focus();
  }, [line]);

  async function send(at: number | null, message: string, done: () => void) {
    if (!data?.exercise || at === null || !message.trim()) return;
    setSending(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ exerciseId: data.exercise.id, line: at, text: message.trim() }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Envoi impossible");
      done();
      toast("Commentaire envoyé à l’élève");
      void load();
    } catch (e) {
      void alertError(e instanceof Error ? e.message : "Envoi impossible");
    } finally {
      setSending(false);
    }
  }

  const sendLine = () =>
    send(line, text, () => {
      setText("");
      setLine(null);
    });

  const lines = (data?.code ?? "").split("\n");
  const lang = data?.exercise?.lang ?? "python";
  const card = data?.card;

  return (
    <motion.div className="fixed inset-0 z-50 flex justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button aria-label="Fermer" className="absolute inset-0 cursor-default" style={{ background: "color-mix(in srgb, var(--ink) 35%, transparent)" }} onClick={onClose} />
      <motion.aside
        role="dialog"
        aria-label={card ? `Code de ${card.name}` : "Code de l’élève"}
        initial={{ x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 40, opacity: 0 }}
        transition={{ duration: 0.3, ease }}
        className="relative flex h-full w-full max-w-[760px] flex-col overflow-hidden border-l"
        style={{ background: "var(--bg)", borderColor: "var(--line)" }}
      >
        <header className="flex items-center gap-3 border-b px-5 py-4" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
          {card && <Avatar name={card.name} id={card.id} />}
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate font-semibold">{card?.name ?? "…"}</p>
            <p className="m-0 truncate text-[13px]" style={{ color: "var(--ink-soft)" }}>
              {data?.exercise ? `${data.exercise.title} · ${data.exercise.chapter}` : "Pas encore dans un exercice"}
              {card && (card.state === "active" || card.state === "stuck") ? " · en direct" : ""}
              {card?.via === "vscode" ? " · 💻 VS Code" : ""}
            </p>
          </div>
          <Link href={`/enseignant/discussions?classe=${classId}&eleve=${studentId}`} className="inline-flex flex-none items-center gap-1.5 rounded-full border px-3 py-2 text-[13px] font-semibold no-underline" style={{ borderColor: "var(--line-strong)", color: "var(--accent)" }}>
            <Icon name="chat" size={15} /> Message
          </Link>
          <button onClick={onClose} className="rounded-full p-2" aria-label="Fermer le code" style={{ color: "var(--ink-soft)" }}>
            <Icon name="x" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!data ? (
            <p style={{ color: "var(--ink-soft)" }}>{failed ? "Impossible de lire le code pour l’instant…" : "Chargement du code…"}</p>
          ) : !data.exercise ? (
            <p style={{ color: "var(--ink-soft)" }}>Cet élève n’a pas encore ouvert d’exercice. Son code apparaîtra ici dès qu’il ou elle commencera.</p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>
                {card?.done ? <span style={{ color: "#23A55A" }}>✓ Exercice réussi</span> : <span>✗ {card?.fails ?? 0} essai(s) raté(s)</span>}
                <span>{data.code === data.exercise.starter ? "Pas encore modifié (énoncé de départ)" : `${lines.length} ligne${lines.length > 1 ? "s" : ""}`}</span>
                <button className="underline" onClick={() => setShowInstr((v) => !v)}>{showInstr ? "Masquer l’énoncé" : "Voir l’énoncé"}</button>
                <span className="ml-auto">{failed ? "Connexion perdue…" : "Mis à jour toutes les 3 s"}</span>
              </div>
              {showInstr && (
                <div className="exercise-instr mb-3 rounded-(--radius) border p-3 text-[14px]" style={{ borderColor: "var(--line)", background: "var(--paper)" }} dangerouslySetInnerHTML={{ __html: data.exercise.instr }} />
              )}
              <p className="m-0 mb-2 text-[13px]" style={{ color: "var(--ink-soft)" }}>Clique sur une ligne pour laisser un commentaire à l’élève.</p>
              <div className="overflow-x-auto rounded-(--radius) border font-mono text-[13.5px] leading-[1.6]" style={{ borderColor: "var(--line)", background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
                {lines.map((l, i) => {
                  const n = i + 1;
                  const notes = data.notes.filter((x) => x.line === n);
                  const open = line === n;
                  return (
                    <div key={n}>
                      <button
                        type="button"
                        onClick={() => setLine(open ? null : n)}
                        className="group flex w-full min-w-max text-left"
                        style={{ background: open ? "color-mix(in srgb, var(--accent) 14%, transparent)" : notes.length ? "color-mix(in srgb, #E8902A 10%, transparent)" : undefined }}
                      >
                        <span className="w-10 shrink-0 select-none pr-3 text-right" style={{ color: "var(--editor-ink)", opacity: 0.45 }}>{n}</span>
                        <span className="whitespace-pre pr-4" dangerouslySetInnerHTML={{ __html: highlightCode(l, lang) || " " }} />
                        <span className="ml-auto pr-3 opacity-0 group-hover:opacity-60">💬</span>
                      </button>
                      {notes.map((x) => (
                        <div key={x.id} className="mx-3 my-1 ml-10 rounded-lg px-3 py-1.5 font-sans text-[13px]" style={{ background: "var(--paper)", border: "1px solid var(--line)", color: "var(--ink)" }}>
                          <span>💬 {x.text}</span>
                          <span className="ml-2 text-[12px]" style={{ color: x.readAt ? "#23A55A" : "var(--ink-soft)" }}>{x.readAt ? "✓ lu" : "envoyé"}</span>
                          <Reply name={data.card.name} reply={x.reply} />
                        </div>
                      ))}
                      <AnimatePresence>
                        {open && (
                          <motion.form
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden font-sans"
                            style={{ color: "var(--ink)" }}
                            onSubmit={(e) => {
                              e.preventDefault();
                              void sendLine();
                            }}
                          >
                            <div className="flex flex-col gap-2 px-3 py-2 pl-10">
                              <textarea
                                ref={inputRef}
                                value={text}
                                maxLength={NOTE_MAX}
                                rows={2}
                                onChange={(e) => setText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    void sendLine();
                                  }
                                }}
                                placeholder={`Ton commentaire sur la ligne ${n} `}
                                className="w-full resize-none rounded-lg border px-3 py-2 text-[14px]"
                                style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
                              />
                              <div className="flex items-center gap-2">
                                <span className="text-[12px]" style={{ color: "var(--ink-soft)" }}>{text.length} / {NOTE_MAX}</span>
                                <span className="ml-auto" />
                                <Button variant="ghost" onClick={() => setLine(null)}>Annuler</Button>
                                <Button type="submit" disabled={sending || !text.trim()}>{sending ? "Envoi…" : "Envoyer"}</Button>
                              </div>
                            </div>
                          </motion.form>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
              <form
                className="mt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(0, overall, () => setOverall(""));
                }}
              >
                <label htmlFor="mot-general" className="mb-1.5 block text-[14.5px] font-semibold">Ton commentaire sur tout l’exercice</label>
                {!!data.general?.length && (
                  <ul className="m-0 mb-2 flex list-none flex-col gap-1.5 p-0">
                    {data.general.map((x) => (
                      <li key={x.id} className="rounded-lg border-l-4 px-3 py-2 text-[14px]" style={{ borderColor: "var(--accent)", background: "var(--paper)" }}>
                        {x.text} <span className="text-[12.5px]" style={{ color: x.readAt ? "var(--success)" : "var(--ink-soft)" }}>{x.readAt ? "✓ lu" : "envoyé"}</span>
                        <Reply name={data.card.name} reply={x.reply} />
                      </li>
                    ))}
                  </ul>
                )}
                <textarea id="mot-general" value={overall} maxLength={NOTE_MAX} rows={3} onChange={(e) => setOverall(e.target.value)} placeholder="Ce qui est bien, ce qu’il faut améliorer…" className="w-full resize-y rounded-lg border px-3 py-2 text-[16px] sm:text-[14px]" style={{ borderColor: "var(--line-strong)", background: "var(--paper)", color: "var(--ink)" }} />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{overall.length} / {NOTE_MAX}</span>
                  <Button type="submit" disabled={sending || !overall.trim()}>{sending ? "Envoi…" : "Envoyer à l’élève"}</Button>
                </div>
              </form>
            </>
          )}
        </div>
      </motion.aside>
    </motion.div>
  );
}
