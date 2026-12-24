"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { alertError, confirmAction, toast } from "@/lib/swal";
import {
  Avatar,
  Button,
  Card,
  CodeChip,
  EmptyState,
  Field,
  HeadRow,
  Loading,
  Message,
  PageHeader,
  Panel,
  RolePill,
  Row,
  Shell,
  StatCard,
  StatGrid,
  TableCard,
  Tabs,
  TabPanel,
  ease,
  fieldCls,
  fieldStyle,
} from "@/components/staff/kit";
import { Icon } from "@/components/staff/icons";
import { StudentPicker } from "@/components/staff/StudentPicker";
import { AccountSearch, Pager, fetchAccounts, useAccounts } from "@/components/staff/useAccounts";
import { PAGE_SIZE, type AccountRow } from "@/lib/adminAccounts";

type UserRow = AccountRow;

type ClassRow = { id: string; code: string; name: string; memberCount: number; teacher: { id: string; name: string } | null };

/** Classes affichées d'un coup ; le bouton en montre autant de plus. */
const STEP = 24;

async function post(body: object) {
  const r = await fetch("/api/classes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, error: (d as { error?: string }).error };
}

export default function AdminClassesPage() {
  const accounts = useAccounts();
  const [profs, setProfs] = useState<UserRow[]>([]);
  const [picked, setPicked] = useState<UserRow | null>(null);
  const [visible, setVisible] = useState(STEP);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"classes" | "users">("classes");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const [teachers, cRes] = await Promise.all([fetchAccounts({ role: "teacher", sort: "name", size: 500 }), fetch("/api/classes")]);
      if (!cRes.ok) throw new Error();
      const cData = await cRes.json();
      setProfs(teachers.users);
      setClasses(cData.classes ?? []);
      setError(null);
    } catch {
      setError("Impossible de charger les données. Cette page est réservée aux administrateurs.");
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
    setCreating(true);
    const r = await post({ action: "create", name, teacherId: fd.get("teacherId") || undefined });
    setCreating(false);
    if (!r.ok) return void alertError(r.error ?? "Impossible de créer la classe.");
    form.reset();
    void toast(`Classe « ${name} » créée`);
    void load();
  }

  async function handleChangeTeacher(c: ClassRow, select: HTMLSelectElement) {
    const t = profs.find((u) => u.id === select.value);
    if (!t) return;
    const ok = await confirmAction({
      title: `Confier « ${c.name} » à ${t.name || t.email || "ce compte"} ?`,
      text: c.teacher ? `${c.teacher.name} n'aura plus accès à cette classe. Les élèves et les devoirs restent.` : "La classe apparaîtra dans son espace enseignant.",
      confirm: "Confier",
      icon: "question",
    });
    if (!ok) {
      select.value = c.teacher?.id ?? "";
      return;
    }
    const r = await fetch(`/api/classes/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teacherId: t.id }) });
    if (!r.ok) {
      select.value = c.teacher?.id ?? "";
      const d = await r.json().catch(() => ({}));
      return void alertError((d as { error?: string }).error ?? "Impossible de changer le ou la prof.");
    }
    void toast("Classe confiée");
    void load();
  }

  async function handleDeleteClass(c: ClassRow) {
    const ok = await confirmAction({
      title: `Supprimer « ${c.name} » ?`,
      text: "Les élèves ne seront plus liés à aucune classe. Cette action est irréversible.",
      confirm: "Supprimer",
      danger: true,
    });
    if (!ok) return;
    const r = await fetch(`/api/classes/${c.id}`, { method: "DELETE" });
    if (!r.ok) return void alertError("Impossible de supprimer la classe.");
    void toast("Classe supprimée");
    void load();
  }

  async function handleAddMember(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!picked) return void alertError("Choisis d'abord un·e élève dans la liste proposée.");
    const fd = new FormData(e.currentTarget);
    const r = await post({
      action: "addMember",
      classId: fd.get("classId"),
      userId: picked.id,
      memberRole: "student",
    });
    if (!r.ok) return void alertError(r.error ?? "Impossible d'ajouter l'élève.");
    void toast("Élève ajouté·e");
    setPicked(null);
    void load();
    accounts.reload();
  }

  async function handleRemoveMember(classId: string, className: string, userId: string, userName: string) {
    const ok = await confirmAction({
      title: "Retirer ce membre ?",
      text: `${userName} ne fera plus partie de la classe « ${className} ».`,
      confirm: "Retirer",
      danger: true,
      icon: "question",
    });
    if (!ok) return;
    const r = await post({ action: "removeMember", classId, userId });
    if (!r.ok) return void alertError(r.error ?? "Impossible de retirer le membre.");
    void toast("Membre retiré");
    void load();
    accounts.reload();
  }

  async function handleChangeRole(u: UserRow, select: HTMLSelectElement) {
    const role = select.value;
    if (role === u.role) return;
    const labels: Record<string, string> = { student: "élève", teacher: "enseignant·e", admin: "administrateur" };
    const ok = await confirmAction({
      title: "Changer le rôle ?",
      text: `${u.name || u.email || "Ce compte"} passera de ${labels[u.role] ?? u.role} à ${labels[role] ?? role}.`,
      confirm: "Changer",
      icon: "question",
      danger: role === "admin",
    });
    if (!ok) {
      select.value = u.role; // back to the saved value
      return;
    }
    const r = await fetch(`/api/admin/users/${u.id}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (!r.ok) {
      select.value = u.role;
      const d = await r.json().catch(() => ({}));
      return void alertError((d as { error?: string }).error ?? "Impossible de changer le rôle.");
    }
    void toast("Rôle mis à jour");
    void load(); // la liste des profs a pu changer
    accounts.reload();
  }

  if (loading)
    return (
      <Shell>
        <Loading label="Chargement des classes…" />
      </Shell>
    );
  if (error)
    return (
      <Shell>
        <Message text={error} />
      </Shell>
    );

  const counts = accounts.data?.counts ?? { student: 0, teacher: 0, admin: 0 };
  const students = counts.student;
  const total = counts.student + counts.teacher + counts.admin;
  const shownUsers = accounts.data?.users ?? [];

  return (
    <Shell>
      <PageHeader
        eyebrow="Administration"
        title="Classes et rôles"
        subtitle="Crée les classes et confie chacune à un·e prof. Toi seul·e peux en créer."
        mood="idea"
      />

      <StatGrid>
        <StatCard index={0} icon="school" label="Classes" value={classes.length} />
        <StatCard index={1} icon="users" tone="success" label="Élèves" value={students} />
        <StatCard index={2} icon="book" tone="ia" label="Enseignant·es" value={counts.teacher} />
        <StatCard index={3} icon="user" tone="warn" label="Comptes" value={total} />
      </StatGrid>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "classes", label: "Classes", icon: "school", count: classes.length },
          { key: "users", label: "Utilisateurs", icon: "users", count: total },
        ]}
      />

      <TabPanel k={tab}>
        {tab === "classes" ? (
          <>
            <Card className="mb-6 p-4 md:p-5">
              <form onSubmit={handleCreateClass} className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                <Field label="Nouvelle classe" className="flex-1">
                  <input name="name" maxLength={60} required placeholder="Ex. : Terminale C — Lycée Savorgnan" className={fieldCls} style={fieldStyle} />
                </Field>
                <Field label="Prof de la classe" className="sm:w-64">
                  <select name="teacherId" defaultValue="" className={fieldCls} style={fieldStyle}>
                    <option value="">À choisir plus tard</option>
                    {profs.map((t) => (
                      <option key={t.id} value={t.id}>{t.name || t.email || "(sans nom)"}</option>
                    ))}
                  </select>
                </Field>
                <Button type="submit" icon="plus" disabled={creating}>
                  {creating ? "Création…" : "Créer la classe"}
                </Button>
              </form>
            </Card>

            {classes.length === 0 ? (
              <Card>
                <EmptyState title="Aucune classe pour l'instant" text="Crée la première ci-dessus : un code d'invitation est généré tout seul." />
              </Card>
            ) : (
              <motion.div layout className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                <AnimatePresence initial={false}>
                  {classes.slice(0, visible).map((c, i) => (
                    <motion.div
                      key={c.id}
                      layout
                      initial={{ opacity: 0, y: 16, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.94 }}
                      transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.04, ease }}
                    >
                      <Card hover className="flex h-full flex-col p-5">
                        <div className="mb-4 flex items-start justify-between gap-3">
                          <Link href={`/admin/classes/${c.id}`} className="min-w-0 no-underline" style={{ color: "var(--ink)" }}>
                            <span className="block truncate font-display text-[20px] font-semibold hover:text-[var(--accent)]">{c.name}</span>
                            <span className="text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                              {c.memberCount} membre{c.memberCount > 1 ? "s" : ""}
                            </span>
                          </Link>
                          <Button size="sm" variant="danger" icon="trash" title={`Supprimer ${c.name}`} onClick={() => void handleDeleteClass(c)} />
                        </div>
                        <label className="mb-4 block text-[12.5px]" style={{ color: c.teacher ? "var(--ink-soft)" : "var(--warn)" }}>
                          {c.teacher ? "Prof" : "Pas encore de prof"}
                          <select
                            key={c.teacher?.id ?? ""}
                            defaultValue={c.teacher?.id ?? ""}
                            aria-label={`Prof de ${c.name}`}
                            onChange={(e) => void handleChangeTeacher(c, e.currentTarget)}
                            className={`${fieldCls} mt-1 py-1.5 text-[13.5px]`}
                            style={fieldStyle}
                          >
                            {!c.teacher && <option value="">{profs.length ? "Choisir un·e prof…" : "Aucun compte enseignant"}</option>}
                            {profs.map((t) => (
                              <option key={t.id} value={t.id}>{t.name || t.email || "(sans nom)"}</option>
                            ))}
                          </select>
                        </label>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                          <CodeChip code={c.code} size="sm" />
                          <Link
                            href={`/admin/classes/${c.id}`}
                            className="group inline-flex items-center gap-1 text-[13px] font-semibold no-underline"
                            style={{ color: "var(--accent)" }}
                          >
                            Ouvrir
                            <span className="transition-transform group-hover:translate-x-1">
                              <Icon name="arrowRight" size={15} />
                            </span>
                          </Link>
                        </div>
                      </Card>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
            {classes.length > visible && (
              <div className="mt-5 text-center">
                <Button variant="ghost" onClick={() => setVisible((n) => n + STEP)}>
                  Voir plus de classes ({classes.length - visible})
                </Button>
              </div>
            )}

            {classes.length > 0 && students > 0 && (
              <Panel icon="plus" title="Ajouter un·e élève à une classe" className="mt-10">
                <Card className="p-4 md:p-5">
                  <form onSubmit={handleAddMember} className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-start">
                    <Field label="Classe">
                      <select name="classId" className={fieldCls} style={fieldStyle}>
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>
                    </Field>
                    <div>
                      <span className="mb-1.5 block text-[12.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>Élève</span>
                      <StudentPicker value={picked} onChange={setPicked} />
                    </div>
                    <Button type="submit" icon="plus" disabled={!picked} className="md:mt-[26px]">
                      Ajouter
                    </Button>
                  </form>
                </Card>
              </Panel>
            )}
          </>
        ) : (
          <>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row">
              <AccountSearch value={accounts.filters.q} onChange={(q) => accounts.change({ q })} />
              <select aria-label="Filtrer par rôle" value={accounts.filters.role} onChange={(e) => accounts.change({ role: e.target.value as typeof accounts.filters.role })} className={`${fieldCls} sm:w-44`} style={fieldStyle}>
                <option value="all">Tous les rôles</option>
                <option value="student">Élèves</option>
                <option value="teacher">Enseignant·es</option>
                <option value="admin">Admins</option>
              </select>
            </div>
            {shownUsers.length === 0 ? (
              <Card>
                <EmptyState title={accounts.busy ? "Chargement…" : total ? "Personne ne correspond" : "Aucun utilisateur pour l'instant"} />
              </Card>
            ) : (
              <TableCard minWidth={760}>
                <thead>
                  <HeadRow columns={["Compte", "Rôle", "Changer le rôle", "Classes"]} />
                </thead>
                <tbody>
                    {shownUsers.map((u, i) => (
                      <Row key={u.id} index={i}>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-3">
                            <Avatar name={u.name || u.email || "?"} id={u.id} />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{u.name || "(sans nom)"}</span>
                              <span className="block truncate text-[12px]" style={{ color: "var(--ink-faint)" }}>
                                {u.email || "—"}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <RolePill role={u.role} />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            key={`${u.id}-${u.role}`}
                            aria-label={`Rôle de ${u.name || u.email || "ce compte"}`}
                            defaultValue={u.role}
                            onChange={(e) => void handleChangeRole(u, e.currentTarget)}
                            className={`${fieldCls} w-auto py-1.5 text-[13px]`}
                            style={fieldStyle}
                          >
                            <option value="student">Élève</option>
                            <option value="teacher">Enseignant·e</option>
                            <option value="admin">Administrateur</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          {u.classes.length === 0 ? (
                            <span style={{ color: "var(--ink-faint)" }}>—</span>
                          ) : (
                            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                              {u.classes.map((c) => (
                                <li
                                  key={c.id}
                                  className="inline-flex items-center gap-1 rounded-full border py-0.5 pl-2.5 pr-1 text-[12.5px]"
                                  style={{ borderColor: "var(--line-strong)", color: "var(--ink-soft)" }}
                                >
                                  {c.name}
                                  <span style={{ color: "var(--ink-faint)" }}>· {c.role === "teacher" ? "ens." : "élève"}</span>
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveMember(c.id, c.name, u.id, u.name || u.email || "Ce membre")}
                                    className="flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:bg-[var(--error-soft)]"
                                    style={{ color: "var(--error)" }}
                                    aria-label={`Retirer ${u.name || u.email || "ce membre"} de la classe ${c.name}`}
                                    title="Retirer de la classe"
                                  >
                                    <Icon name="x" size={12} strokeWidth={2.4} />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </Row>
                    ))}
                </tbody>
              </TableCard>
            )}
            <Pager data={accounts.data} size={PAGE_SIZE} busy={accounts.busy} failed={accounts.failed} onPage={(page) => accounts.change({ page })} onRetry={accounts.reload} />
          </>
        )}
      </TabPanel>
    </Shell>
  );
}
