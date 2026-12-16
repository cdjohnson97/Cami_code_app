"use client";

import { NotifSettings } from "@/components/NotifSettings";
import { PhotoPicker } from "@/components/PhotoPicker";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mascot } from "@/components/Mascot";
import { useAppStore } from "@/store/useAppStore";
import { alertError, confirmAction, toast } from "@/lib/swal";
import type { AppState } from "@/lib/types";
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
  RolePill,
  ease,
  fieldCls,
  fieldStyle,
  persistTheme,
  spring,
} from "./kit";
import { Icon } from "./icons";

// « Paramètres » of the staff spaces (/admin/parametres, /enseignant/parametres): the display
// name, the theme, and the settings of a class. Every write goes through an API route that reads
// the role in the database (PUT /api/me for one's own preferences, PATCH /api/classes/[id]).

type Me = { id: string; role: string; name: string | null; email: string | null; preferences?: { name?: string | null; theme?: AppState["theme"] } | null };
type ClassItem = { id: string; code: string; name: string; memberCount: number };
type ClassSettings = { id: string; code: string; name: string; codeExpiresAt: string | null; maxStudents: number | null };

const THEMES: { key: AppState["theme"]; label: string; hint: string }[] = [
  { key: "light", label: "Clair", hint: "Fond lumineux" },
  { key: "dark", label: "Sombre", hint: "Repose les yeux le soir" },
  { key: "auto", label: "Automatique", hint: "Suit l'appareil" },
];

/** A tiny picture of the app in a given theme (colours copied from globals.css). */
function ThemeSwatch({ theme }: { theme: AppState["theme"] }) {
  const light = { bg: "#F4F7FB", paper: "#FFFFFF", line: "#DCE3EC", accent: "#014F86", ink: "#10233A" };
  const dark = { bg: "#0F1622", paper: "#172131", line: "#2A3546", accent: "#5AA8E0", ink: "#EAF1F8" };
  const half = (c: typeof light) => (
    <div className="flex h-full flex-1 flex-col gap-1 p-1.5" style={{ background: c.bg }}>
      <div className="h-1.5 w-3/5 rounded-full" style={{ background: c.accent }} />
      <div className="flex-1 rounded-[5px] border p-1" style={{ background: c.paper, borderColor: c.line }}>
        <div className="mb-1 h-1 w-4/5 rounded-full" style={{ background: c.ink, opacity: 0.5 }} />
        <div className="h-1 w-3/5 rounded-full" style={{ background: c.ink, opacity: 0.25 }} />
      </div>
    </div>
  );
  return (
    <div className="flex h-[70px] overflow-hidden rounded-[12px] border" style={{ borderColor: "var(--line)" }}>
      {theme === "light" ? half(light) : theme === "dark" ? half(dark) : (
        <>
          {half(light)}
          {half(dark)}
        </>
      )}
    </div>
  );
}

export function StaffSettings({ area }: { area: "admin" | "teacher" }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const theme = useAppStore((s) => s.theme);

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [settings, setSettings] = useState<ClassSettings | null>(null);
  const [classError, setClassError] = useState<string | null>(null);
  const [savingClass, setSavingClass] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [meR, clsR] = await Promise.all([fetch("/api/me"), fetch("/api/classes")]);
        if (meR.status === 401) throw new Error("Connecte-toi d'abord pour régler ton espace.");
        if (!meR.ok) throw new Error("Impossible de charger ton profil.");
        const meData: Me = await meR.json();
        const clsData = clsR.ok ? await clsR.json() : { classes: [] };
        if (!alive) return;
        setMe(meData);
        setName(meData.preferences?.name ?? meData.name ?? "");
        const list: ClassItem[] = clsData.classes ?? [];
        setClasses(list);
        // ?classe=<id> (from a class page's « Réglages » button) preselects that class
        const wanted = new URLSearchParams(window.location.search).get("classe");
        setSelected(list.find((c) => c.id === wanted)?.id ?? list[0]?.id ?? "");
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Impossible de charger les paramètres.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const loadClass = useCallback(async (classId: string) => {
    setSettings(null);
    setClassError(null);
    if (!classId) return;
    const r = await fetch(`/api/classes/${classId}/stats`);
    if (r.status === 403) return setClassError("Seul·e l'enseignant·e qui a créé cette classe (ou un admin) peut la régler.");
    if (!r.ok) return setClassError("Impossible de charger cette classe.");
    const d = await r.json();
    setSettings({
      id: d.class.id,
      code: d.class.code,
      name: d.class.name,
      codeExpiresAt: d.class.codeExpiresAt,
      maxStudents: d.class.maxStudents,
    });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the class picked in the list
    void loadClass(selected);
  }, [selected, loadClass]);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim().slice(0, 30);
    setSavingName(true);
    const r = await fetch("/api/me", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: { name: clean || null } }),
    });
    setSavingName(false);
    if (!r.ok) return void alertError("Impossible d'enregistrer ton nom.");
    setMe((m) => (m ? { ...m, preferences: { ...m.preferences, name: clean || null } } : m));
    void toast("Nom enregistré");
  }

  async function patchClass(body: object, done: string) {
    if (!settings) return false;
    setSavingClass(true);
    const r = await fetch(`/api/classes/${settings.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setSavingClass(false);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      void alertError((d as { error?: string }).error ?? "Impossible d'enregistrer les réglages de la classe.");
      return false;
    }
    const updated = (d as { class?: ClassSettings }).class;
    if (updated) {
      setSettings(updated);
      setClasses((list) => list.map((c) => (c.id === updated.id ? { ...c, name: updated.name, code: updated.code } : c)));
    }
    void toast(done);
    return true;
  }

  async function saveClass(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const max = String(fd.get("maxStudents") ?? "").trim();
    const exp = String(fd.get("codeExpiresAt") ?? "").trim();
    await patchClass(
      {
        name: String(fd.get("name") ?? "").trim(),
        codeExpiresAt: exp || null,
        maxStudents: max ? Number(max) : null,
      },
      "Réglages de la classe enregistrés"
    );
  }

  async function newCode() {
    const ok = await confirmAction({
      title: "Générer un nouveau code ?",
      text: "L'ancien code et l'ancien QR code ne marcheront plus. Les élèves déjà inscrits restent dans la classe.",
      confirm: "Nouveau code",
      icon: "question",
    });
    if (ok) await patchClass({ regenerateCode: true }, "Nouveau code généré");
  }

  if (loading) return <Loading label="Chargement des paramètres…" />;
  if (error)
    return (
      <Message text={error}>
        <Link href={`/login?callbackUrl=${area === "admin" ? "/admin/parametres" : "/enseignant/parametres"}`} className="btn-primary btn-sm no-underline">
          Se connecter
        </Link>
      </Message>
    );
  if (!me) return <Message text="Profil introuvable." />;
  if (me.role === "student")
    return (
      <Message text="Ces paramètres sont réservés aux enseignant·es. Tes propres réglages sont dans le parcours." mood="wink">
        <Link href="/reglages" className="btn-primary btn-sm no-underline">
          Mes réglages
        </Link>
      </Message>
    );

  const displayName = me.preferences?.name || me.name || me.email || "Toi";
  const classPage = (id: string) => (area === "admin" ? `/admin/classes/${id}` : `/enseignant/classes/${id}`);

  return (
    <>
      <PageHeader eyebrow="Paramètres" title="Ton espace, à ta façon" subtitle="Ton nom, le thème de KyaCode et les réglages de tes classes." mood="idea" />

      <div className="grid gap-x-6 lg:grid-cols-[1fr_1fr]">
        <Panel icon="user" title="Profil" description="Le nom affiché dans KyaCode, pour tes élèves et dans les tableaux de bord.">
          <Card className="p-5">
            <div className="mb-5 flex items-center gap-4">
              <div className="min-w-0">
                <p className="truncate text-[17px] font-semibold">{displayName}</p>
                <p className="truncate text-[13px]" style={{ color: "var(--ink-faint)" }}>
                  {me.email || "—"}
                </p>
                <div className="mt-1">
                  <RolePill role={me.role} />
                </div>
              </div>
            </div>
            <div className="mb-5"><PhotoPicker id={me.id} name={displayName} /></div>
            <form onSubmit={saveName} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Field label="Nom affiché" hint="30 caractères au plus. Vide = le nom de ton compte Google ou email." className="flex-1">
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Ex. : M. Mabiala" className={fieldCls} style={fieldStyle} />
              </Field>
              <Button type="submit" icon="check" disabled={savingName}>
                {savingName ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </form>
          </Card>
        </Panel>

        <Panel icon="bell" title="Notifications" description="Être prévenu·e sur ton téléphone ou ton ordinateur.">
          <Card className="p-5"><NotifSettings /></Card>
        </Panel>

        <Panel icon="palette" title="Apparence" description="Le thème s'applique ici et dans tout le parcours, sur tes appareils connectés.">
          <Card className="p-5">
            <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Thème">
              {THEMES.map((t) => {
                const active = theme === t.key;
                return (
                  <motion.button
                    key={t.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => persistTheme(t.key)}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    className="relative min-w-0 rounded-[16px] border p-2 text-left transition-colors"
                    style={{ borderColor: active ? "var(--accent)" : "var(--line)", background: active ? "var(--accent-soft)" : "var(--bg)" }}
                  >
                    <ThemeSwatch theme={t.key} />
                    <span className="mt-2 flex min-w-0 items-center justify-between gap-1">
                      <span className="min-w-0 truncate text-[12px] font-semibold sm:text-[13px]">{t.label}</span>
                      <AnimatePresence>
                        {active && (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0 }}
                            transition={spring}
                            className="flex h-5 w-5 flex-none items-center justify-center rounded-full"
                            style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                          >
                            <Icon name="check" size={12} strokeWidth={2.6} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                    <span className="hidden text-[11.5px] sm:block" style={{ color: "var(--ink-faint)" }}>
                      {t.hint}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </Card>
        </Panel>
      </div>

      <Panel
        icon="school"
        title="Réglages des classes"
        description="Renomme une classe, limite le nombre d'élèves, fais expirer son code ou génères-en un nouveau."
      >
        {classes.length === 0 ? (
          <Card>
            <EmptyState
              title="Aucune classe à régler"
              text={area === "admin" ? "Crée une classe dans l'onglet Classes." : "L'administrateur ne t'a pas encore confié de classe."}
              action={
                <Link href={area === "admin" ? "/admin/classes" : "/enseignant"} className="btn-primary btn-sm no-underline">
                  {area === "admin" ? "Aller aux classes" : "Mes classes"}
                </Link>
              }
            />
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="flex gap-2 overflow-x-auto border-b p-3" style={{ borderColor: "var(--line)" }} role="tablist" aria-label="Classe à régler">
              {classes.map((c) => {
                const active = c.id === selected;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelected(c.id)}
                    className="relative isolate flex-none rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors"
                    style={{ color: active ? "var(--accent-ink)" : "var(--ink-soft)" }}
                  >
                    {active && <motion.span layoutId="settings-class-pill" transition={spring} className="absolute inset-0 -z-10 rounded-full" style={{ background: "var(--accent)" }} />}
                    <span className="relative z-10">{c.name}</span>
                  </button>
                );
              })}
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={selected + (settings ? "-ok" : classError ? "-err" : "-wait")}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease }}
                className="p-5"
              >
                {classError ? (
                  <div className="flex items-center gap-3 text-[14px]" style={{ color: "var(--ink-soft)" }}>
                    <Mascot mood="crossed" size={56} variant="2d" />
                    {classError}
                  </div>
                ) : !settings ? (
                  <p className="text-[13.5px]" style={{ color: "var(--ink-faint)" }}>
                    Chargement…
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_auto]">
                    <form key={settings.id + settings.name + settings.codeExpiresAt + settings.maxStudents} onSubmit={saveClass} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Nom de la classe" className="sm:col-span-2">
                        <input name="name" required maxLength={60} defaultValue={settings.name} className={fieldCls} style={fieldStyle} />
                      </Field>
                      <Field label="Le code expire le" hint="Vide = jamais.">
                        <input name="codeExpiresAt" type="date" defaultValue={settings.codeExpiresAt ? settings.codeExpiresAt.slice(0, 10) : ""} className={fieldCls} style={fieldStyle} />
                      </Field>
                      <Field label="Élèves au maximum" hint="Vide = pas de limite.">
                        <input name="maxStudents" type="number" min={1} max={1000} defaultValue={settings.maxStudents ?? ""} className={fieldCls} style={fieldStyle} />
                      </Field>
                      <div className="flex flex-wrap gap-2 sm:col-span-2">
                        <Button type="submit" icon="check" disabled={savingClass}>
                          {savingClass ? "Enregistrement…" : "Enregistrer"}
                        </Button>
                        <Link href={classPage(settings.id)} className="no-underline">
                          <Button variant="ghost" icon="arrowRight">
                            Ouvrir la classe
                          </Button>
                        </Link>
                      </div>
                    </form>
                    <div className="flex flex-col items-start gap-3 rounded-[16px] border p-4 md:items-center" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                      <span className="text-[12.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>
                        Code d&apos;invitation
                      </span>
                      <CodeChip code={settings.code} />
                      <Button size="sm" variant="ghost" icon="refresh" disabled={savingClass} onClick={() => void newCode()}>
                        Nouveau code
                      </Button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </Card>
        )}
      </Panel>
    </>
  );
}
