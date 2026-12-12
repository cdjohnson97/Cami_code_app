import { expect, test, type Page } from "@playwright/test";

/**
 * Test de fumée du « voyage du grand O » (/complexite) : la course de la 1re scène, puis le défi
 * de Gauss (le code de départ avec sa boucle est refusé en O(n), la formule est acceptée en O(1)),
 * sans aucune erreur dans la console. Puis le voyage Python s'ouvre.
 */

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`exception: ${e.message}`));
  return errors;
}

test("le voyage du grand O : la course, puis le défi de Gauss", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.goto("/complexite");

  await expect(page.getByRole("button", { name: /Lancer la course/ })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /Lancer la course/ }).click();

  const gauss = page.getByRole("button", { name: "Scène 4 sur 8" });
  await expect(gauss).toBeEnabled({ timeout: 60_000 });
  await gauss.click();
  const tab = page.getByRole("tab", { name: "⚡ La ruse de Gauss" });
  await expect(tab).toBeVisible({ timeout: 60_000 });
  await tab.click();

  const run = page.getByRole("button", { name: "▶ Exécuter" });
  await run.click();
  await expect(page.locator("main").getByText(/il reste une boucle/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("img", { name: /Étapes mesurées sur ton code : O\(n\)/ })).toBeVisible();

  await page.getByRole("textbox", { name: "Ton code pour le défi « La ruse de Gauss »" }).fill("FONCTION somme_rapide(n)\n    RETOURNER n * (n + 1) // 2\nFINFONCTION");
  await expect(run).toBeEnabled({ timeout: 30_000 });
  await run.click();
  await expect(page.getByRole("img", { name: /Étapes mesurées sur ton code : O\(1\)/ })).toBeVisible({ timeout: 30_000 });

  await page.goto("/complexite-python");
  await expect(page.getByRole("tab", { name: "📱 Le répertoire Mobile Money" })).toBeVisible({ timeout: 60_000 });

  expect(errors).toEqual([]);
});
