"use client";

import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { alertError, confirmAction, swal, toast } from "@/lib/swal";
import { QrCode } from "@/components/QrCode";
import { classJoinUrl } from "@/lib/classJoin";
import {
  Avatar,
  Button,
  Card,
  CodeChip,
  EmptyState,
  HeadRow,
  Loading,
  Message,
  Panel,
  Reveal,
  RolePill,
  Row,
  Shell,
  StatCard,
  StatGrid,
  TableCard,
} from "@/components/staff/kit";

type Member = { userId: string; role: string; name: string | null; email: string | null };
type ClassDetail = { id: string; code: string; name: string; teacherId: string; members: Member[] };

const BACK = { href: "/admin/classes", label: "Toutes les classes" };

export default function AdminClassDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [data, setData] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joinUrl, setJoinUrl] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/classes/${id}`);
      if (!r.ok) throw new Error();
      const d: ClassDetail = await r.json();
      setData(d);
      setJoinUrl(classJoinUrl(d.code));
      setError(null);
    } catch {
      setError("Impossible de charger la classe.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load from the API
    void load();
  }, [load]);

  async function patch(body: object, done: string) {
    const r = await fetch(`/api/classes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      return void alertError((d as { error?: string }).error ?? "Impossible de modifier la classe.");
    }
    void toast(done);
    void load();
  }

  async function handleRename() {
    if (!data) return;
    const r = await swal({
      title: "Renommer la classe",
      input: "text",
      inputValue: data.name,
      inputAttributes: { maxlength: "60", "aria-label": "Nouveau nom" },
      showCancelButton: true,
      confirmButtonText: "Renommer",
      cancelButtonText: "Annuler",
      reverseButtons: true,
      inputValidator: (v: string) => (!v.trim() ? "Le nom ne peut pas être vide." : undefined),
    });
    if (r.isConfirmed && typeof r.value === "string" && r.value.trim() !== data.name) await patch({ name: r.value.trim() }, "Classe renommée");
  }

  async function handleNewCode() {
    const ok = await confirmAction({
      title: "Générer un nouveau code ?",
      text: "L'ancien code et l'ancien QR code ne marcheront plus. Les membres actuels restent dans la classe.",
      confirm: "Nouveau code",
      icon: "question",
    });
    if (ok) await patch({ regenerateCode: true }, "Nouveau code généré");
  }

  async function handleDeleteClass() {
    const ok = await confirmAction({
      title: "Supprimer la classe ?",
      text: "Les élèves ne seront plus liés à aucune classe. Cette action est irréversible.",
      confirm: "Supprimer",
      danger: true,
    });
    if (!ok) return;
    const r = await fetch(`/api/classes/${id}`, { method: "DELETE" });
    if (!r.ok) return void alertError("Impossible de supprimer la classe.");
    void toast("Classe supprimée");
    router.push("/admin/classes");
  }

  async function handleRemoveMember(member: Member) {
    const ok = await confirmAction({
      title: "Retirer ce membre ?",
      text: `${member.name || member.email || "Ce membre"} ne fera plus partie de cette classe.`,
      confirm: "Retirer",
      danger: true,
      icon: "question",
    });
    if (!ok) return;
    const r = await fetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "removeMember", classId: id, userId: member.userId }),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      return void alertError((d as { error?: string }).error ?? "Impossible de retirer le membre.");
    }
    void toast("Membre retiré");
    void load();
  }

  if (loading)
    return (
      <Shell back={BACK}>
        <Loading label="Chargement de la classe…" />
      </Shell>
    );
  if (error || !data)
    return (
      <Shell back={BACK}>
        <Message text={error ?? "Classe introuvable."} />
      </Shell>
    );

  const teachers = data.members.filter((m) => m.role === "teacher");
  const students = data.members.filter((m) => m.role === "student");

  const memberTable = (list: Member[], empty: string) =>
    list.length === 0 ? (
      <Card>
        <EmptyState title={empty} mood="curious" />
      </Card>
    ) : (
      <TableCard minWidth={520}>
        <thead>
          <HeadRow columns={["Membre", "Rôle", ""]} />
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {list.map((m, i) => (
              <Row key={m.userId} index={i}>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-3">
                    <Avatar name={m.name || m.email || "?"} id={m.userId} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{m.name || "(sans nom)"}</span>
                      <span className="block truncate text-[12px]" style={{ color: "var(--ink-faint)" }}>
                        {m.email || "—"}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3">
                  <RolePill role={m.role} />
                </td>
                <td className="px-4 py-3 text-right">
                  <Button size="sm" variant="danger" icon="x" onClick={() => void handleRemoveMember(m)}>
                    Retirer
                  </Button>
                </td>
              </Row>
            ))}
          </AnimatePresence>
        </tbody>
      </TableCard>
    );

  return (
    <Shell back={BACK}>
      <Reveal>
        <Card className="mb-8 overflow-hidden">
          <div className="grid gap-6 p-5 md:grid-cols-[1fr_auto] md:p-7">
            <div className="min-w-0">
              <div className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--accent)" }}>
                Classe
              </div>
              <h1 className="mb-3 font-display text-[30px] font-semibold leading-tight md:text-[36px]">{data.name}</h1>
              <p className="mb-4 text-[14px]" style={{ color: "var(--ink-soft)" }}>
                Code d&apos;invitation à partager avec les élèves.
              </p>
              <CodeChip code={data.code} size="lg" />
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="ghost" icon="edit" onClick={() => void handleRename()}>
                  Renommer
                </Button>
                <Button variant="ghost" icon="refresh" onClick={() => void handleNewCode()}>
                  Nouveau code
                </Button>
                <Button variant="danger" icon="trash" onClick={() => void handleDeleteClass()}>
                  Supprimer
                </Button>
              </div>
            </div>
            <div className="flex flex-col items-center justify-center rounded-[18px] border p-4" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              {joinUrl && <QrCode data={joinUrl} size={180} />}
              <p className="mt-2 max-w-[200px] break-all text-center text-[11px]" style={{ color: "var(--ink-faint)" }}>
                {joinUrl}
              </p>
            </div>
          </div>
        </Card>
      </Reveal>

      <StatGrid>
        <StatCard index={0} icon="users" tone="success" label="Élèves" value={students.length} />
        <StatCard index={1} icon="book" tone="ia" label="Enseignant·es" value={teachers.length} />
      </StatGrid>

      <Panel icon="book" title={`Enseignant·es (${teachers.length})`}>
        {memberTable(teachers, "Aucun·e enseignant·e pour l'instant")}
      </Panel>
      <Panel icon="users" title={`Élèves (${students.length})`}>
        {memberTable(students, "Aucun élève pour l'instant")}
      </Panel>
    </Shell>
  );
}
