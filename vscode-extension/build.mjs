// Assemble l'extension en un seul fichier (dist/extension.js) avec le moteur, le cours et les
// correcteurs du site, importés depuis ../src (alias « @ »). `vscode` reste externe (fourni par VS Code).
import { build, context } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";

const options = {
  entryPoints: ["src/extension.ts"],
  bundle: true,
  outfile: "dist/extension.js",
  platform: "node",
  format: "cjs",
  target: "node20",
  external: ["vscode"],
  alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) },
  sourcemap: false,
  minify: true,
  logLevel: "info",
};

// Le panneau (webview) : React, Kya 3D et Mishka 3D du site. `@/lib/mishkaAssets` est remplacé par
// une version qui trouve les fichiers de Mishka dans media/ de l'extension.
const mishkaAssets = fileURLToPath(new URL("./webview/mishkaAssets.ts", import.meta.url));
const webview = {
  entryPoints: ["webview/main.tsx"],
  bundle: true,
  outfile: "dist/webview.js",
  platform: "browser",
  format: "iife",
  target: "es2022",
  jsx: "automatic",
  alias: options.alias,
  define: { "process.env.NODE_ENV": '"production"' },
  minify: true,
  logLevel: "warning",
  logOverride: { "unsupported-directive": "silent" },
  plugins: [{
    name: "mishka-assets",
    setup(b) {
      b.onResolve({ filter: /lib\/mishkaAssets$/ }, () => ({ path: mishkaAssets }));
    },
  }],
};

/** dist/site.css : les couleurs du site (globals.css, clair et sombre) et les classes Tailwind des vues des missions. */
async function siteCss() {
  const globals = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const block = (start) => globals.slice(globals.indexOf("{", globals.indexOf(start)), globals.indexOf("}", globals.indexOf(start)) + 1);
  const from = fileURLToPath(new URL("./webview/site.css", import.meta.url));
  const { css } = await postcss([tailwind({ optimize: true })]).process(await readFile(from, "utf8"), { from });
  await mkdir(new URL("./dist/", import.meta.url), { recursive: true });
  await writeFile(new URL("./dist/site.css", import.meta.url), `:where(body)${block("\n:root {")}\n:where(body:not(.vscode-light))${block('\nhtml[data-theme="dark"] {')}\n${css}`);
}

await siteCss();
if (process.argv.includes("--watch")) {
  await (await context(options)).watch();
  await (await context(webview)).watch();
} else {
  await build(options);
  await build(webview);
  if (process.argv.includes("--tests")) {
    await build({ ...options, entryPoints: ["test/suite.ts"], outfile: "dist-test/suite.js", minify: false });
  }
}
