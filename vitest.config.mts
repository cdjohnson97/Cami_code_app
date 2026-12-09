import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests unitaires (logique pure, sans navigateur). Les tests de bout en bout (Playwright) sont
// dans tests/e2e et lancés par playwright.config.ts.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
