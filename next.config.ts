import type { NextConfig } from "next";

// The cloud backend (MongoDB + Google sign-in via Auth.js) is optional. It switches on when every
// required server variable is present (see .env.local.example) — or when CAMI_CLOUD_ENABLED=true
// is set explicitly, which is how the Docker image is built: secrets are only given to the
// container at run time and must never be baked into the image (see Dockerfile).
// Only the resulting boolean is exposed to the bundle — never the secrets themselves — so client
// components can hide the "Compte" card instead of calling an auth endpoint that isn't configured.
const cloudEnabled =
  process.env.CAMI_CLOUD_ENABLED === "true" ||
  Boolean(
    process.env.MONGODB_URI &&
      process.env.AUTH_SECRET &&
      process.env.AUTH_GOOGLE_ID &&
      process.env.AUTH_GOOGLE_SECRET
  );

// The build's version: the date it was built. Shared by the pages and the service worker
// (app/sw.js), so the app can tell whether the worker waiting to take over is really newer than
// the page on screen (lib/pwa.ts → « Une nouvelle version est prête »).
const buildTime = process.env.CAMI_BUILD_TIME || new Date().toISOString();

// Ce que le navigateur a le droit de charger : seulement ce qui vient de KyaCode. `unsafe-inline` reste nécessaire (les
// pages sont préparées d'avance pour marcher hors ligne, donc sans jeton par visite) ; `wasm-unsafe-eval` sert aux
// personnages 3D, et `about:` à l'aperçu des pages HTML de l'élève (components/html/Preview.tsx).
const dev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' data: blob:${dev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self' about:",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  // Self-contained server (.next/standalone/server.js + only the node_modules it needs):
  // what the Docker image ships.
  output: "standalone",
  env: {
    CAMI_CLOUD_ENABLED: cloudEnabled ? "true" : "false",
    CAMI_BUILD_TIME: buildTime,
  },
};

export default nextConfig;
