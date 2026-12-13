// Building blocks shared by the staff pages (/admin, /enseignant, /eleve). The components live
// in components/staff/kit.tsx (client); this file keeps the plain helpers that server
// components call, and re-exports the components under their historic names.

export {
  StaffShell as Shell,
  Message,
  Card,
  HeadRow,
  ProgressBar,
  PageHeader,
  Panel,
  Reveal,
  StatGrid,
  StatCard,
  TableCard,
  Row,
  RolePill,
  Avatar,
  EmptyState,
  Loading,
} from "@/components/staff/kit";

export const formatDate = (d: Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—";

/** "1,5" — French decimal, at most one digit. */
export const formatAvg = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
