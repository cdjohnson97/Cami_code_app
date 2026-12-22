"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar, Button, ease } from "@/components/staff/kit";
import { Icon } from "@/components/staff/icons";
import { applyEvent, applyTyping, type ChatEvent, type ChatMsg as Msg, type Writer } from "@/lib/chatLive";
import { MESSAGE_MAX, receipts, TYPING_MS, typingLabel } from "@/lib/classNews";
import { alertError, confirmAction } from "@/lib/swal";
import { useChatStream } from "./useChatStream";

// La discussion d'une classe (2026-12-15) : les élèves et le ou la prof écrivent, et peuvent répondre à un
// message précis. Tout arrive en direct (`messages/flux`, voir `useChatStream`), y compris qui est en train d'écrire. Avec `eleve`, ce sont
// les messages privés entre cet·te élève et le ou la prof (même écran, même route). Le ou la prof peut supprimer un message.

const TYPING_EVERY = 3000; // « en train d'écrire » : un signal toutes les 3 s au plus
const timeFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" });

type Person = { id: string; name: string };

/** Qui écrit en ce moment : les photos les unes sur les autres, trois points qui bougent. */
function Typing({ people }: { people: Person[] }) {
  return (
    <div className="flex min-h-9 items-center gap-2 px-3 pb-2 text-[13px]" style={{ color: "var(--ink-soft)" }} role="status">
      {people.length > 0 && (
        <>
          <span className="flex -space-x-2.5" aria-hidden>
            {people.slice(0, 4).map((p) => (
              <span key={p.id} className="rounded-full" style={{ border: "2px solid var(--paper)" }}><Avatar id={p.id} name={p.name} size={26} /></span>
            ))}
            {people.length > 4 && <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full text-[11px] font-semibold" style={{ background: "var(--bg-soft)", border: "2px solid var(--paper)" }}>+{people.length - 4}</span>}
          </span>
          <span className="min-w-0 truncate">{typingLabel(people.map((p) => p.name))}</span>
          <span className="flex gap-0.5" aria-hidden>
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} animate={{ y: [0, -4, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
            ))}
          </span>
        </>
      )}
    </div>
  );
}

export function ClassChat({ classId, eleve, compact = false, onSeen }: { classId: string; eleve?: string; /** pages du ou de la prof : une petite fenêtre, pas tout l’écran */ compact?: boolean; onSeen?: () => void }) {
  const query = eleve ? `?eleve=${eleve}` : "";
  const url = `/api/classes/${classId}/messages${query}`;
  const [typing, setTyping] = useState<Writer[]>([]);
  const [peer, setPeer] = useState<(Person & { seenAt?: number }) | null>(null);
  const lastTyping = useRef(0);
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

  // Ce qui arrive pendant une lecture de la liste : la réponse ne le contient peut-être pas encore.
  const reading = useRef(new Set<ChatEvent[]>());
  const meRef = useRef("");
  const seenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const meanwhile: ChatEvent[] = [];
    reading.current.add(meanwhile);
    const r = await fetch(url, { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? ((await r.json().catch(() => null)) as { me: string; staff: boolean; messages: Msg[]; peer?: (Person & { seenAt?: number }) | null } | null) : null;
    reading.current.delete(meanwhile);
    setFailed(!d);
    if (!d) return;
    meRef.current = d.me;
    setPeer((p) => (d.peer ? { ...d.peer, seenAt: Math.max(d.peer.seenAt ?? 0, p?.seenAt ?? 0) } : null));
    setMe(d.me);
    setStaff(d.staff);
    setMsgs(meanwhile.reduce(applyEvent, d.messages));
    seenRef.current?.();
  }, [url]);

  /** Dit au serveur que je viens de lire, une seule fois pour plusieurs messages rapprochés. */
  const flushSeen = useCallback(() => {
    if (!seenTimer.current) return;
    clearTimeout(seenTimer.current);
    seenTimer.current = null;
    void fetch(url, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seen: true }) }).catch(() => {});
    seenRef.current?.();
  }, [url]);

  const receive = useCallback(
    (ev: ChatEvent) => {
      for (const list of reading.current) list.push(ev);
      setMsgs((l) => l && applyEvent(l, ev));
      setTyping((l) => applyTyping(l, ev, meRef.current, Date.now()));
      if (ev.type === "ecrit") setTimeout(() => setTyping((l) => applyTyping(l, null, meRef.current, Date.now())), TYPING_MS + 50);
      if (ev.type === "vu") setPeer((p) => (p?.id === ev.id ? { ...p, seenAt: Math.max(p.seenAt ?? 0, ev.at) } : p));
      if (ev.type === "message" && ev.message.authorId !== meRef.current) seenTimer.current ??= setTimeout(flushSeen, eleve ? 400 : 4000);
    },
    [eleve, flushSeen],
  );

  useChatStream(`/api/classes/${classId}/messages/flux${query}`, { load, receive, leave: flushSeen });

  // Reste en bas quand un message arrive, sauf si on remonte lire l'historique.
  useEffect(() => {
    const el = box.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  function write(v: string) {
    setText(v);
    if (!v.trim() || Date.now() - lastTyping.current < TYPING_EVERY) return;
    lastTyping.current = Date.now();
    void fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ typing: true }) }).catch(() => {});
  }

  async function send() {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t, replyTo: reply?.id ?? null }) }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as { error?: string; message?: Msg } | null;
    setSending(false);
    if (!r?.ok) return void alertError(d?.error ?? "Message non envoyé. Vérifie ta connexion.");
    setText("");
    lastTyping.current = 0;
    setReply(null);
    atBottom.current = true;
    if (d?.message) receive({ type: "message", message: d.message });
  }

  async function remove(m: Msg) {
    if (!(await confirmAction({ title: "Supprimer ce message ?", text: m.text.slice(0, 120), confirm: "Supprimer", danger: true }))) return;
    const r = await fetch(`${url}${query ? "&" : "?"}message=${m.id}`, { method: "DELETE" });
    if (!r.ok) return void alertError("Suppression impossible.");
    receive({ type: "supprime", id: m.id });
  }

  function jump(id: string) {
    const el = box.current?.querySelector<HTMLElement>(`[data-msg="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.animate([{ background: "var(--accent-soft)" }, { background: "transparent" }], { duration: 1400 });
  }

  const read = peer ? receipts(msgs ?? [], me, peer.seenAt ?? 0) : {};

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
      {peer && (
        <div className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
          <Avatar id={peer.id} name={peer.name} size={40} />
          <p className="m-0 min-w-0">
            <b className="block truncate text-[15px]">{peer.name}</b>
            <span className="block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>Conversation privée</span>
          </p>
        </div>
      )}
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className={`flex ${compact ? "h-[clamp(180px,34dvh,320px)]" : "h-[max(220px,min(520px,100dvh-480px))] lg:h-[min(60vh,520px)]"} flex-col gap-2 overflow-y-auto p-3 [scrollbar-width:thin]`}
        role="log"
        aria-label="Messages"
        tabIndex={0}
      >
        {msgs === null ? (
          <p className="m-auto text-[13.5px]" style={{ color: "var(--ink-faint)" }}>{failed ? "Impossible de charger la discussion. Nouvel essai dans quelques secondes…" : "Chargement…"}</p>
        ) : !msgs.length ? (
          <p className="m-auto max-w-xs text-center text-[13.5px]" style={{ color: "var(--ink-faint)" }}>{eleve ? "Pas encore de message. Écris le premier !" : "Personne n’a encore écrit. Lance la discussion : une question, une astuce, un bonjour !"}</p>
        ) : (
          <AnimatePresence initial={false}>
            {msgs.map((m) => {
              const mine = m.authorId === me;
              const prof = m.role !== "student";
              return (
                <motion.div key={m.id} data-msg={m.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease }} className={`group flex gap-2 rounded-xl px-1 ${mine ? "flex-row-reverse" : ""}`}>
                  <Avatar name={m.authorName} size={30} id={m.authorId} />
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
                    <div className="mt-0.5 flex gap-3 text-[12.5px] opacity-70 group-hover:opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100">
                      <button type="button" onClick={() => setReply(m)} className="font-semibold" style={{ color: "var(--accent)" }}>Répondre</button>
                      {(mine || staff) && <button type="button" onClick={() => void remove(m)} style={{ color: "var(--error)" }}>Supprimer</button>}
                    </div>
                    {m.id === read.seen && <span className="text-[12.5px] font-semibold" style={{ color: "var(--accent)" }}>✓✓ Vu</span>}
                    {m.id === read.sent && <span className="text-[12.5px]" style={{ color: "var(--ink-soft)" }}>✓ Envoyé</span>}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
      <Typing people={typing} />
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
            onChange={(e) => write(e.target.value)}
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
            className="max-h-32 min-h-11 flex-1 resize-y rounded-xl border px-3 py-2 text-[16px] outline-none sm:text-[14px] focus:border-[var(--accent)]"
            style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
          />
          <Button icon="check" disabled={sending || !text.trim()} onClick={() => void send()}>Envoyer</Button>
        </div>
      </div>
    </div>
  );
}
