import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // v86, copié tel quel (le vrai Linux de /vrai-linux)
    "public/atelier-linux/**",
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // Sorties de Playwright (rapports, traces), non versionnées.
  globalIgnores(["test-results/**", "playwright-report/**", "blob-report/**"]),
  // Extension VS Code : fichiers assemblés et dépendances à elle.
  globalIgnores(["vscode-extension/dist/**", "vscode-extension/dist-test/**", "vscode-extension/node_modules/**", "vscode-extension/*.mjs"]),
  // Code porté tel quel depuis l'ancienne version (fichier HTML unique), déjà validé sur les 109
  // exercices : on ne le retouche pas pour plaire au linter (voir CLAUDE.md, « Porting »).
  // `algoEngineCore.js` est l'interpréteur copié octet par octet ; `curriculum.ts` et
  // `algoEngine.ts` gardent `// @ts-nocheck` volontairement.
  globalIgnores(["src/lib/algoEngineCore.js"]),
  // Logiciel Windows : parcours construit et installeurs (non versionnés).
  globalIgnores(["dist-embarque/**", "dist-electron/**", "electron/node_modules/**", "android/**"]),
  // Electron (processus principal, preload en bac à sable) et electron-builder : CommonJS obligatoire.
  {
    files: ["electron/**/*.cjs", "electron-builder.config.cjs", "scripts/**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    files: ["src/lib/curriculum.ts", "src/lib/algoEngine.ts"],
    rules: {
      "@typescript-eslint/ban-ts-comment": "off",
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
]);

export default eslintConfig;
