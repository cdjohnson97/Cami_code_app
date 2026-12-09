import { expect, test, type Page } from "@playwright/test";

/**
 * Test de fumée de « L'histoire de Kya » : réveiller Kya, aller à la scène des classes, suivre la
 * leçon jusqu'à « Créer mon équipe », créer les trois robots et lancer un défi (raté, puis réussi),
 * sans aucune erreur dans la console.
 */

/** Collects console errors and uncaught exceptions of the page. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`exception: ${e.message}`));
  return errors;
}

test("l'histoire de Kya : réveil, leçon sur les classes, un défi des robots", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/kya");

  // l'écran de lancement passe, puis Kya dort
  const wake = page.getByRole("button", { name: "☝️ Réveiller Kya" });
  await expect(wake).toBeVisible({ timeout: 60_000 });
  // le bouton pulse sans fin (scale 1 → 1,06) : il n'est jamais « stable » pour Playwright
  await wake.click({ force: true });
  await expect(page.getByText("Bonjour ! Moi, c'est Kya.")).toBeVisible();

  // scène des classes, par la barre des scènes (accessible dès que Kya a fini de parler)
  const classes = page.getByRole("button", { name: "Scène 6 sur 9" });
  await expect(classes).toBeEnabled({ timeout: 60_000 });
  await classes.click();
  await expect(page.getByText("Partie 3 · Avancé")).toBeVisible();

  // la leçon, ligne par ligne
  await page.getByRole("button", { name: "📘 Commencer la leçon" }).click({ timeout: 60_000 });
  const nextLine = page.getByRole("button", { name: "Ligne suivante →" });
  const createTeam = page.getByRole("button", { name: "🤖 Créer mon équipe →" });
  for (let k = 0; k < 20 && !(await createTeam.isVisible()); k++) await nextLine.click();
  await createTeam.click();

  // les trois robots, un de chaque classe
  for (const bot of ['bip = Sauteur("Bip") ➕', 'nova = Danseuse("Nova") ➕', 'pixel = Musicien("Pixel") ➕']) {
    const create = page.getByRole("button", { name: bot });
    await expect(create).toBeEnabled({ timeout: 30_000 });
    await create.click();
  }

  // les défis apparaissent une fois l'équipe au complet
  const tab = page.getByRole("tab", { name: /Bip, 3 sauts/ });
  await expect(tab).toBeVisible({ timeout: 60_000 });
  await expect(tab).toHaveAttribute("aria-selected", "true");
  // 2,4 s après le 3e robot, l'équipe danse puis Kya présente les défis : ses répliques
  // écraseraient la réponse à un défi lancé trop tôt, donc on attend la dernière
  await expect(page.getByText("À toi de les diriger !", { exact: false })).toBeVisible({ timeout: 60_000 });

  const run = page.getByRole("button", { name: "▶ Exécuter" });
  await expect(run).toBeEnabled({ timeout: 30_000 });

  // le code de départ : un seul saut, Kya le fait remarquer
  await run.click();
  await expect(page.getByText("Bip a sauté 1 fois, il en faut 3.")).toBeVisible({ timeout: 30_000 });

  // la solution : le défi est réussi
  await expect(run).toBeEnabled({ timeout: 30_000 });
  await page.getByLabel("Ton code pour le défi « Bip, 3 sauts »").fill("for i in range(3):\n    bip.sauter()");
  await run.click();
  await expect(page.getByText("Trois sauts, et seul Bip a bougé", { exact: false })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("tab", { name: /Bip, 3 sauts.*✓/ })).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});
