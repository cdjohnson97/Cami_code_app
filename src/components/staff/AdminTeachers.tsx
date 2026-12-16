"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { copyToClipboard } from "@/lib/clipboard";
import { alertError, confirmAction, toast } from "@/lib/swal";
import { Avatar, Button, Card, EmptyState, Field, HeadRow, Loading, PageHeader, Panel, Row, TableCard, ease, fieldCls, fieldStyle, formatDate } from "./kit";
import { Icon } from "./icons";

// /admin/enseignants : l'admin crée directement un compte enseignant (email + mot de passe), ou
// donne le rôle enseignant à un compte qui existe déjà. Les identifiants sont montrés une seule fois.

type Teacher = { id: string; name: string | null; email: string | null; createdAt: string; withPassword: boolean; classes: { id: string; name: string }[]; students: number };
type Created = { name: string; email: string; password: string | null };

function CredentialsCard({ created, onClose }: { created: Created; onClose: () => void }) {
  const loginUrl = typeof window === "undefined" ? "/login" : `${window.location.origin}/login`;
  const text = `Bonjour ${created.name},\nTon compte enseignant KyaCode est prêt.\nConnexion : ${loginUrl}\nEmail : ${created.email}${created.password ? `\nMot de passe : ${created.password}` : ""}\nUne fois connecté·e, ton espace est dans le menu : « Mon espace enseignant ».`;
  return (
    <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3, ease }}>
      <Card className="mb-6 border-2 p-5" >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px]" style={{ background: "var(--success-soft, var(--accent-soft))", color: "var(--success, var(--accent))" }}>
            <Icon name="check" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[16px] font-semibold">Compte de {created.name} créé</p>
            <p className="m-0 mt-1 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
              {created.password ? "Transmets-lui ces identifiants. Le mot de passe ne sera plus affiché après." : "Le mot de passe est celui que tu as choisi."}
            </p>
            <dl className="m-0 mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
              <dt style={{ color: "var(--ink-faint)" }}>Connexion</dt>
              <dd className="m-0 break-all">{loginUrl}</dd>
              <dt style={{ color: "var(--ink-faint)" }}>Email</dt>
              <dd className="m-0 break-all font-semibold">{created.email}</dd>
              {created.password && (
                <>
                  <dt style={{ color: "var(--ink-faint)" }}>Mot de passe</dt>
                  <dd className="m-0 font-mono text-[15px] font-bold tracking-wide" data-testid="new-password">{created.password}</dd>
                </>
              )}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button icon="copy" onClick={async () => void ((await copyToClipboard(text)) ? toast("Message copié : colle-le dans un email ou WhatsApp") : alertError("Copie impossible."))}>
                Copier le message à envoyer
              </Button>
              <Button variant="ghost" onClick={onClose}>J’ai transmis, fermer</Button>
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

export function AdminTeachers() {
  const [teachers, setTeachers] = useState<Teacher[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [ownPassword, setOwnPassword] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/enseignants", { cache: "no-store" });
    if (!r.ok) return void alertError("Impossible de charger les enseignant·e·s.");
    setTeachers(((await r.json()) as { teachers: Teacher[] }).teachers);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- premier chargement depuis l'API
    void load();
  }, [load]);

  async function post(body: object) {
    const r = await fetch("/api/admin/enseignants", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { r, d: (await r.json().catch(() => ({}))) as { error?: string; password?: string | null; existing?: { name: string | null; role: string } } };
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get("name") ?? "").trim();
    const email = String(fd.get("email") ?? "").trim();
    const password = ownPassword ? String(fd.get("password") ?? "") : "";
    setBusy(true);
    const { r, d } = await post({ name, email, password });
    if (r.status === 409 && d.existing) {
      setBusy(false);
      if (d.existing.role === "teacher") return void alertError(`${email} est déjà enseignant·e.`, "Déjà inscrit·e");
      const ok = await confirmAction({
        title: "Ce compte existe déjà",
        text: `${d.existing.name ?? email} a déjà un compte (${d.existing.role === "admin" ? "admin" : "élève"}). Lui donner le rôle enseignant ? Son mot de passe ne change pas.`,
        confirm: "Oui, en faire un·e enseignant·e",
        icon: "question",
      });
      if (!ok) return;
      setBusy(true);
      const p = await post({ email, promote: true });
      setBusy(false);
      if (!p.r.ok) return void alertError(p.d.error ?? "Impossible de changer le rôle.");
      form.reset();
      void toast(`${email} est maintenant enseignant·e`);
      return void load();
    }
    setBusy(false);
    if (!r.ok) return void alertError(d.error ?? "Impossible de créer le compte.");
    form.reset();
    setOwnPassword(false);
    setCreated({ name, email: email.toLowerCase(), password: d.password ?? null });
    void load();
  }

  async function demote(t: Teacher) {
    const ok = await confirmAction({
      title: "Retirer le rôle enseignant ?",
      text: `${t.name ?? t.email} redeviendra élève et n’aura plus accès à l’espace enseignant. Ses classes restent.`,
      confirm: "Retirer le rôle",
      danger: true,
    });
    if (!ok) return;
    const r = await fetch(`/api/admin/users/${t.id}/role`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "student" }) });
    if (!r.ok) return void alertError("Impossible de changer le rôle.");
    void toast("Rôle retiré");
    void load();
  }

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Enseignant·e·s"
        subtitle="Crée directement le compte d’un·e enseignant·e : tu lui transmets ses identifiants, et son espace est prêt dès sa première connexion."
        mood="wave"
      />

      <AnimatePresence>{created && <CredentialsCard created={created} onClose={() => setCreated(null)} />}</AnimatePresence>

      <Panel icon="plus" title="Nouveau compte enseignant">
        <Card className="p-4 md:p-5">
          <form onSubmit={create} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Nom affiché">
                <input name="name" required maxLength={80} placeholder="Ex. : M. Mabiala" className={fieldCls} style={fieldStyle} />
              </Field>
              <Field label="Email (son identifiant de connexion)">
                <input name="email" type="email" required maxLength={254} placeholder="prenom.nom@ecole.cg" className={fieldCls} style={fieldStyle} />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-[14px]">
              <input type="checkbox" checked={ownPassword} onChange={(e) => setOwnPassword(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              Choisir moi-même le mot de passe (sinon, KyaCode en génère un, facile à recopier)
            </label>
            {ownPassword && (
              <Field label="Mot de passe (8 caractères au moins)">
                <input name="password" type="text" minLength={8} maxLength={128} required autoComplete="new-password" className={fieldCls} style={fieldStyle} />
              </Field>
            )}
            <div className="flex justify-end">
              <Button type="submit" icon="user" disabled={busy}>
                {busy ? "Création…" : "Créer le compte enseignant"}
              </Button>
            </div>
          </form>
        </Card>
      </Panel>

      <Panel icon="school" title="Les enseignant·e·s" description="Un compte qui existe déjà (Google ou email) peut aussi devenir enseignant : tape son adresse ci-dessus.">
        {!teachers ? (
          <Loading label="Chargement des enseignant·e·s…" />
        ) : teachers.length === 0 ? (
          <Card>
            <EmptyState title="Aucun·e enseignant·e pour l’instant" text="Crée le premier compte ci-dessus." mood="idea" />
          </Card>
        ) : (
          <TableCard minWidth={620}>
            <thead>
              <HeadRow columns={["Enseignant·e", "Classes", "Élèves", "Depuis", ""]} />
            </thead>
            <tbody>
              {teachers.map((t, i) => (
                <Row key={t.id} index={i}>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={t.name ?? t.email ?? "?"} size={30} id={t.id} />
                      <span className="min-w-0">
                        <span className="block font-semibold">{t.name ?? "(sans nom)"}</span>
                        <span className="block text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                          {t.email}
                          {!t.withPassword && " · Google"}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3">{t.classes.length ? t.classes.map((c) => c.name).join(", ") : <span style={{ color: "var(--ink-faint)" }}>aucune</span>}</td>
                  <td className="px-4 py-3 tabular-nums">{t.students}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(t.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="danger" icon="x" title={`Retirer le rôle enseignant de ${t.name ?? t.email}`} onClick={() => void demote(t)} />
                  </td>
                </Row>
              ))}
            </tbody>
          </TableCard>
        )}
      </Panel>
    </>
  );
}
