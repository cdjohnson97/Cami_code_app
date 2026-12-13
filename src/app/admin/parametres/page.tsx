import Link from "next/link";
import { checkAdminAccess } from "../access";
import { Message, Shell } from "../ui";
import { StaffSettings } from "@/components/staff/StaffSettings";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const access = await checkAdminAccess();
  return <Shell>{access.ok ? <StaffSettings area="admin" /> : (
        <Message text={access.message}>
          <Link href="/login?callbackUrl=/admin/parametres" className="btn-primary btn-sm no-underline">
            Se connecter
          </Link>
        </Message>
      )}</Shell>;
}
