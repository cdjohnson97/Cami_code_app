import { NextResponse, type NextRequest } from "next/server";
import { corsHeaders } from "@/lib/cors";
import { refusal } from "@/lib/requestGuard";

// Avant chaque route d'API : CORS pour les applis (logiciel PC, Android, voir lib/cors.ts), puis refus des écritures
// venues d'un autre site et des corps démesurés (lib/requestGuard.ts). Next 16 : `proxy.ts`, plus `middleware.ts`.

export function proxy(request: NextRequest) {
  const headers = corsHeaders(request.headers.get("origin"));
  if (request.method === "OPTIONS" && headers["Access-Control-Allow-Origin"]) return new NextResponse(null, { status: 204, headers });
  const no = refusal(request.method, request.headers);
  if (no) return NextResponse.json({ error: no.error }, { status: no.status, headers });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export const config = { matcher: "/api/:path*" };
