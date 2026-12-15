// Le parcours embarqué dans le logiciel PC (Electron, app://kyacode) et l'appli Android (Capacitor) appelle
// l'API depuis une autre origine que le site : seules ces origines exactes sont autorisées (src/proxy.ts).
// Les applis s'identifient par un jeton (Authorization), jamais par cookie : pas d'Allow-Credentials.

export const APP_ORIGINS = ["app://kyacode", "https://localhost", "capacitor://localhost", "http://localhost"];

export function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !APP_ORIGINS.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
