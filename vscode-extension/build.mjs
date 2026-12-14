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

if (process.argv.includes("--watch")) await (await context(options)).watch();
else {
  await build(options);
  if (process.argv.includes("--tests")) {
    await build({ ...options, entryPoints: ["test/suite.ts"], outfile: "dist-test/suite.js", minify: false });
  }
}
