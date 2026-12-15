import { NextResponse, type NextRequest } from "next/server";
import { corsHeaders } from "@/lib/cors";

// CORS de l'API pour les applis (logiciel PC, Android) : voir lib/cors.ts. Le site lui-même n'est pas concerné
// (même origine, pas d'en-tête Origin étranger). Next 16 : `proxy.ts`, plus `middleware.ts`.

export function proxy(request: NextRequest) {
  const headers = corsHeaders(request.headers.get("origin"));
  if (request.method === "OPTIONS" && headers["Access-Control-Allow-Origin"]) return new NextResponse(null, { status: 204, headers });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export const config = { matcher: "/api/:path*" };
