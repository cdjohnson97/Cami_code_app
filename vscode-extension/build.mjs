// Assemble l'extension en un seul fichier (dist/extension.js) avec le moteur, le cours et les
// correcteurs du site, importés depuis ../src (alias « @ »). `vscode` reste externe (fourni par VS Code).
import { build, context } from "esbuild";
import { fileURLToPath } from "node:url";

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
