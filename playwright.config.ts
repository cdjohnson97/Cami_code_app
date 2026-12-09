import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout, contre `next dev`. Port dédié (3210) pour ne pas tomber sur un serveur
// déjà lancé sur 3000 par ailleurs. Sans .env.local, le backend est coupé : rien n'est écrit dans
// MongoDB, et la connexion n'est jamais demandée.
const PORT = Number(process.env.E2E_PORT ?? 3210);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: `npx next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/kya`,
    // la première compilation de /kya par Turbopack peut être longue
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    stdout: "ignore",
    stderr: "pipe",
  },
});
