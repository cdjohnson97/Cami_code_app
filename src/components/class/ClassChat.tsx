"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar, Button, ease } from "@/components/staff/kit";
import { Icon } from "@/components/staff/icons";
import { MESSAGE_MAX } from "@/lib/classNews";
import { alertError, confirmAction } from "@/lib/swal";

// La discussion d'une classe (2026-12-15) : les élèves et le ou la prof écrivent, et peuvent répondre à un
// message précis. Relue toutes les 5 s quand la page est visible. Le ou la prof peut supprimer un message.

type Msg = { id: string; authorId: string; authorName: string; role: "student" | "teacher" | "admin"; text: string; createdAt: number; replyTo: { id: string; authorName: string; text: string } | null };
const POLL_MS = 5000;
const timeFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" });

export function ClassChat({ classId, onSeen }: { classId: string; onSeen?: () => void }) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState("");
  const [staff, setStaff] = useState(false);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Msg | null>(null);
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const seenRef = useRef(onSeen);
  useEffect(() => {
    seenRef.current = onSeen;
  }, [onSeen]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/classes/${classId}/messages`, { cache: "no-store" }).catch(() => null);
    setFailed(!r?.ok);
    if (!r?.ok) return;
    const d = (await r.json()) as { me: string; staff: boolean; messages: Msg[] };
    setMe(d.me);
    setStaff(d.staff);
    setMsgs(d.messages);
    seenRef.current?.();
  }, [classId]);

  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- premier chargement
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  // Reste en bas quand un message arrive, sauf si on remonte lire l'historique.
  useEffect(() => {
    const el = box.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  async function send() {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    const r = await fetch(`/api/classes/${classId}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t, replyTo: reply?.id ?? null }) });
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    setSending(false);
    if (!r.ok) return void alertError(d.error ?? "Message non envoyé.");
    setText("");
    setReply(null);
    atBottom.current = true;
    void load();
  }

  async function remove(m: Msg) {
    if (!(await confirmAction({ title: "Supprimer ce message ?", text: m.text.slice(0, 120), confirm: "Supprimer", danger: true }))) return;
    const r = await fetch(`/api/classes/${classId}/messages?message=${m.id}`, { method: "DELETE" });
    if (!r.ok) return void alertError("Suppression impossible.");
    void load();
  }

  function jump(id: string) {
    const el = box.current?.querySelector<HTMLElement>(`[data-msg="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.animate([{ background: "var(--accent-soft)" }, { background: "transparent" }], { duration: 1400 });
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex h-[min(60vh,520px)] flex-col gap-2 overflow-y-auto p-3 [scrollbar-width:thin]"
        aria-live="polite"
      >
        {msgs === null ? (
          <p className="m-auto text-[13.5px]" style={{ color: "var(--ink-faint)" }}>{failed ? "Impossible de charger la discussion. Nouvel essai dans quelques secondes…" : "Chargement…"}</p>
        ) : !msgs.length ? (
          <p className="m-auto max-w-xs text-center text-[13.5px]" style={{ color: "var(--ink-faint)" }}>Personne n’a encore écrit. Lance la discussion : une question, une astuce, un bonjour !</p>
        ) : (
          <AnimatePresence initial={false}>
            {msgs.map((m) => {
              const mine = m.authorId === me;
              const prof = m.role !== "student";
              return (
                <motion.div key={m.id} data-msg={m.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease }} className={`group flex gap-2 rounded-xl px-1 ${mine ? "flex-row-reverse" : ""}`}>
                  <Avatar name={m.authorName} size={30} />
                  <div className={`flex min-w-0 max-w-[80%] flex-col ${mine ? "items-end" : "items-start"}`}>
                    <span className="mb-0.5 text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
                      <b style={{ color: prof ? "var(--accent)" : "var(--ink-soft)" }}>{mine ? "Toi" : m.authorName}</b>
                      {prof && <span className="ml-1 rounded-full px-1.5 text-[10.5px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>prof</span>} · {timeFmt.format(m.createdAt)}
                    </span>
                    <div className="rounded-2xl px-3 py-2 text-[14px]" style={mine ? { background: "var(--accent)", color: "var(--accent-ink)" } : { background: prof ? "var(--accent-soft)" : "var(--bg-soft)", color: "var(--ink)" }}>
                      {m.replyTo && (
                        <button type="button" onClick={() => jump(m.replyTo!.id)} className="mb-1 block w-full rounded-lg border-l-4 px-2 py-1 text-left text-[12px] opacity-85" style={{ borderColor: mine ? "var(--accent-ink)" : "var(--accent)", background: "color-mix(in srgb, currentColor 8%, transparent)" }}>
                          <b>{m.replyTo.authorName || "…"}</b> <span className="line-clamp-2">{m.replyTo.text}</span>
                        </button>
                      )}
                      <p className="m-0 whitespace-pre-wrap break-words">{m.text}</p>
                    </div>
                    <div className="mt-0.5 flex gap-2 text-[11.5px] opacity-70 group-hover:opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100">
                      <button type="button" onClick={() => setReply(m)} className="font-semibold" style={{ color: "var(--accent)" }}>Répondre</button>
                      {(mine || staff) && <button type="button" onClick={() => void remove(m)} style={{ color: "var(--error)" }}>Supprimer</button>}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
      <div className="border-t p-2.5" style={{ borderColor: "var(--line)" }}>
        <AnimatePresence>
          {reply && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mb-2 flex items-start gap-2 rounded-lg border-l-4 px-2.5 py-1.5 text-[12.5px]" style={{ borderColor: "var(--accent)", background: "var(--bg-soft)" }}>
                <span className="min-w-0 flex-1">
                  Réponse à <b>{reply.authorId === me ? "toi" : reply.authorName}</b> : <span className="line-clamp-1" style={{ color: "var(--ink-soft)" }}>{reply.text}</span>
                </span>
                <button type="button" aria-label="Annuler la réponse" onClick={() => setReply(null)}><Icon name="x" size={14} /></button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            maxLength={MESSAGE_MAX}
            rows={1}
            placeholder="Écris un message…"
            title="Entrée pour envoyer, Maj+Entrée pour aller à la ligne"
            aria-label="Message"
            className="max-h-32 min-h-10 flex-1 resize-y rounded-xl border px-3 py-2 text-[16px] outline-none sm:text-[14px] focus:border-[var(--accent)]"
            style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
          />
          <Button icon="check" disabled={sending || !text.trim()} onClick={() => void send()}>Envoyer</Button>
        </div>
      </div>
    </div>
  );
}
