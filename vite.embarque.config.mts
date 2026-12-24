import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { rmSync } from "node:fs";
import { allRouteSegments } from "./src/lib/routes";

// Build du parcours embarqué dans le logiciel PC (Electron) et l'appli Android (Capacitor) : le même `src/`
// que le site, sans serveur Next. Sortie : dist-embarque/. Aucun secret ici : seulement l'adresse du serveur.
//   KYACODE_API=http://localhost:3000 npm run build:embarque   (essai contre le serveur de dev)

const root = fileURLToPath(new URL(".", import.meta.url));
const shim = (f: string) => fileURLToPath(new URL(`./embarque/shims/${f}`, import.meta.url));
const SERVEUR = process.env.KYACODE_API || "https://cami-ze8d.onrender.com";

/** routes.json : les pages du parcours, pour qu'Electron serve index.html sur un lien direct ou un rechargement. */
function routesEtMenage(): Plugin {
  return {
    name: "kyacode-embarque",
    generateBundle() {
      const chemins = allRouteSegments().map((s) => "/" + s.join("/"));
      this.emitFile({ type: "asset", fileName: "routes.json", source: JSON.stringify(chemins) });
    },
    closeBundle() {
      // Inutiles dans une appli : l'extension VS Code, et le vrai Linux (12 Mo, ouvert sur le site).
      for (const d of ["telechargements", "atelier-linux"]) rmSync(`${root}dist-embarque/${d}`, { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  root: "embarque",
  base: "/",
  publicDir: `${root}public`,
  envDir: false as unknown as string,
  plugins: [react(), tailwindcss(), routesEtMenage()],
  // Tailwind passe par son plugin Vite : pas de postcss.config.mjs (celui de Next) en plus.
  css: { postcss: { plugins: [] } },
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${root}src/` },
      { find: /^next\/navigation$/, replacement: shim("navigation.ts") },
      { find: /^next\/link$/, replacement: shim("link.tsx") },
      { find: /^next\/dynamic$/, replacement: shim("dynamic.tsx") },
    ],
  },
  define: {
    "process.env.CAMI_CLOUD_ENABLED": JSON.stringify("true"),
    "process.env.CAMI_BUILD_TIME": JSON.stringify(process.env.CAMI_BUILD_TIME || new Date().toISOString()),
    "process.env.NEXT_PUBLIC_APP_URL": JSON.stringify(SERVEUR),
    "process.env.NODE_ENV": JSON.stringify("production"),
    "process.env": "{}",
  },
  build: { outDir: `${root}dist-embarque`, emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
