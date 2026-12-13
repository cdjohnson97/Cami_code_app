"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { alertError, toast } from "@/lib/swal";
import {
  Button,
  Card,
  CodeChip,
  EmptyState,
  Field,
  Loading,
  Message,
  PageHeader,
  Panel,
  Shell,
  StatCard,
  StatGrid,
  ease,
  fieldCls,
  fieldStyle,
} from "@/components/staff/kit";
import { Icon, type IconName } from "@/components/staff/icons";

type MyClass = { id: string; code: string; name: string; memberCount: number };

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "plus", title: "Crée une classe", text: "Un code d'invitation à 6 caractères et un QR code sont générés." },
  { icon: "qr", title: "Partage le code", text: "Les élèves le saisissent dans Réglages, ou scannent le QR code." },
  { icon: "calendar", title: "Donne des devoirs", text: "Choisis un exercice du parcours et une date limite." },
  { icon: "chart", title: "Suis la classe", text: "Progression, devoirs rendus, annonces, badges et export CSV." },
];

export default function EnseignantDashboard() {
  const [myClasses, setMyClasses] = useState<MyClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/classes");
      if (r.status === 401) throw new Error("Connecte-toi d'abord pour ouvrir ton espace enseignant.");
      if (!r.ok) throw new Error("Impossible de charger tes classes.");
      const data = await r.json();
      setMyClasses(data.classes ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger tes classes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load from the API
    void load();
  }, [load]);

  async function handleCreateClass(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get("name") ?? "").trim();
    if (!name) return;
    const codeExpiresAt = String(fd.get("codeExpiresAt") ?? "") || undefined;
    const maxStudents = String(fd.get("maxStudents") ?? "");
    setCreating(true);
    const r = await fetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", name, codeExpiresAt, maxStudents: maxStudents ? Number(maxStudents) : undefined }),
    });
    setCreating(false);
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      return void alertError((d as { error?: string }).error ?? "Impossible de créer la classe.");
    }
    form.reset();
    void toast(`Classe « ${name} » créée`);
    void load();
  }

  const scrollToForm = () => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });

  if (loading)
    return (
      <Shell>
        <Loading label="Chargement de tes classes…" />
      </Shell>
    );
  if (error)
    return (
      <Shell>
        <Message text={error}>
          <Link href="/login?callbackUrl=/enseignant" className="btn-primary btn-sm no-underline">
            Se connecter
          </Link>
        </Message>
      </Shell>
    );

  const members = myClasses.reduce((n, c) => n + c.memberCount, 0);

  return (
    <Shell>
      <PageHeader
        eyebrow="Espace enseignant"
        title="Mes classes"
        subtitle="Crée tes classes, donne des devoirs et suis la progression de tes élèves."
        mood="wave"
        actions={
          <Button icon="plus" onClick={scrollToForm}>
            Nouvelle classe
          </Button>
        }
      />

      <StatGrid>
        <StatCard index={0} icon="school" label="Classes" value={myClasses.length} />
        <StatCard index={1} icon="users" tone="success" label="Membres" value={members} hint="toutes classes confondues" />
      </StatGrid>

      <Panel icon="school" title="Tes classes">
        {myClasses.length === 0 ? (
          <Card>
            <EmptyState
              mood="idea"
              title="Tu n'as aucune classe pour l'instant"
              text="Crée ta première classe ci-dessous, puis partage son code avec tes élèves."
              action={
                <Button icon="plus" onClick={scrollToForm}>
                  Créer ma première classe
                </Button>
              }
            />
          </Card>
        ) : (
          <motion.div layout className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence initial={false}>
              {myClasses.map((c, i) => (
                <motion.div
                  key={c.id}
                  layout
                  initial={{ opacity: 0, y: 16, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.05, ease }}
                >
                  <Link href={`/enseignant/classes/${c.id}`} className="block h-full no-underline" style={{ color: "var(--ink)" }}>
                    <Card hover className="group flex h-full flex-col p-5">
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="block truncate font-display text-[20px] font-semibold">{c.name}</span>
                          <span className="text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                            {c.memberCount} membre{c.memberCount > 1 ? "s" : ""}
                          </span>
                        </div>
                        <span
                          className="flex h-9 w-9 flex-none items-center justify-center rounded-full transition-transform group-hover:translate-x-1"
                          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          <Icon name="arrowRight" size={17} />
                        </span>
                      </div>
                      <div className="mt-auto">
                        <CodeChip code={c.code} size="sm" />
                      </div>
                    </Card>
                  </Link>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </Panel>

      <div ref={formRef}>
        <Panel icon="plus" title="Créer une nouvelle classe" description="Le code d'invitation est généré tout seul. La date d'expiration et le nombre maximal d'élèves sont facultatifs (modifiables dans Paramètres).">
          <Card className="p-4 md:p-5">
            <form onSubmit={handleCreateClass} className="grid grid-cols-1 gap-3 md:grid-cols-[1.6fr_1fr_0.8fr_auto] md:items-end">
              <Field label="Nom de la classe">
                <input name="name" required maxLength={60} placeholder="Ex. : 3e A" className={fieldCls} style={fieldStyle} />
              </Field>
              <Field label="Le code expire le">
                <input name="codeExpiresAt" type="date" className={fieldCls} style={fieldStyle} />
              </Field>
              <Field label="Élèves max.">
                <input name="maxStudents" type="number" min={1} max={1000} placeholder="—" className={fieldCls} style={fieldStyle} />
              </Field>
              <Button type="submit" icon="plus" disabled={creating}>
                {creating ? "Création…" : "Créer"}
              </Button>
            </form>
          </Card>
        </Panel>
      </div>

      <Panel icon="sparkle" title="Comment ça marche">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.div
              key={s.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.07, ease }}
            >
              <Card className="h-full p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold"
                    style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                  >
                    {i + 1}
                  </span>
                  <span style={{ color: "var(--accent)" }}>
                    <Icon name={s.icon} size={17} />
                  </span>
                </div>
                <p className="font-semibold">{s.title}</p>
                <p className="mt-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>
                  {s.text}
                </p>
              </Card>
            </motion.div>
          ))}
        </div>
      </Panel>
    </Shell>
  );
}
