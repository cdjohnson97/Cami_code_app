import { NextResponse } from "next/server";
import { lookup } from "@/lib/cloud/glossarySearches";
import { cleanQuery } from "@/lib/glossaryOnline";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/** Un mot absent du glossaire, cherché en ligne. Sans compte (le glossaire est ouvert à tous), donc limité par IP : une école entière en partage une. */
export async function GET(request: Request) {
  const q = cleanQuery(new URL(request.url).searchParams.get("q"));
  if (!q) return NextResponse.json({ error: "Écris un mot, ou une courte expression." }, { status: 400 });
  if (!rateLimit(`glossaire:${clientIp(request)}`, 200, 15 * 60_000)) return NextResponse.json({ error: "Beaucoup de recherches d’un coup. Réessaie dans quelques minutes." }, { status: 429 });
  try {
    return NextResponse.json({ answer: await lookup(q) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Les encyclopédies ne répondent pas pour le moment. Réessaie dans un instant." }, { status: 502 });
  }
}
