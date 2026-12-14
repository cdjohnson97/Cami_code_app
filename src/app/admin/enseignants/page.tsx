import Link from "next/link";
import { checkAdminAccess } from "../access";
import { Message, Shell } from "../ui";
import { AdminTeachers } from "@/components/staff/AdminTeachers";

export const dynamic = "force-dynamic";

export default async function AdminTeachersPage() {
  const access = await checkAdminAccess();
  return (
    <Shell>
      {access.ok ? (
        <AdminTeachers />
      ) : (
        <Message text={access.message}>
          <Link href="/login?callbackUrl=/admin/enseignants" className="btn-primary btn-sm no-underline">
            Se connecter
          </Link>
        </Message>
      )}
    </Shell>
  );
}
