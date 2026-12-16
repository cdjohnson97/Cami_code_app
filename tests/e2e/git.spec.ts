import { expect, test } from "@playwright/test";

// Le parcours Git : une mission réussie en tapant les commandes, puis gardée après rechargement.
test("Git : première mission dans le terminal", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cami_seen_release", "9.9.9"); // pas de carte « Quoi de neuf » devant la page
    if (!localStorage.getItem("cami_state_v1")) localStorage.setItem("cami_state_v1", JSON.stringify({ state: { name: "Test", nameAsked: true, kyaStorySeen: true, mishkaOn: false }, version: 0 }));
  });
  // Git demande un compte : session simulée, rien n'est écrit dans une base.
  await page.route("**/api/**", (r) => r.fulfill({ status: 503, json: {} }));
  await page.route("**/api/auth/session", (r) => r.fulfill({ json: { user: { id: "1".repeat(24), name: "Test", email: "test@example.com" }, expires: "2099-01-01" } }));
  await page.goto("/git");
  const input = page.getByLabel("Ta commande");
  for (const line of ["git init", "git status"]) {
    await input.fill(line);
    await input.press("Enter");
  }
  await expect(page.getByText("Mission réussie")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Ton premier commit" })).toBeVisible();
  await expect(page.getByText("1 / 23 missions")).toBeVisible();
});
