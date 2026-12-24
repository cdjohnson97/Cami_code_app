import { cloudEnabled } from "@/lib/cloud/config";
import { listAccounts } from "@/lib/cloud/accounts";
import { parseAccountQuery } from "@/lib/adminAccounts";
import { checkAdminAccess } from "@/app/admin/access";

const error = (status: number, message: string) => Response.json({ error: message }, { status });

// GET /api/admin/users?q=&role=&sort=&page=&size= : les comptes, par petits groupes (admin uniquement).
export async function GET(request: Request) {
  if (!cloudEnabled) return error(403, "Backend non configuré");
  const access = await checkAdminAccess();
  if (!access.ok) return error(403, access.message);
  return Response.json(await listAccounts(parseAccountQuery(new URL(request.url).searchParams)), { headers: { "cache-control": "no-store" } });
}
