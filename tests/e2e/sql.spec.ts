import { expect, test } from "@playwright/test";

// Le parcours SQL : une erreur expliquée, puis une requête juste, gardée après rechargement.
test("SQL : première requête", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cami_seen_release", "9.9.9"); // pas de carte « Quoi de neuf » devant la page
    if (!localStorage.getItem("cami_state_v1")) localStorage.setItem("cami_state_v1", JSON.stringify({ state: { name: "Test", nameAsked: true, kyaStorySeen: true, mishkaOn: false }, version: 0 }));
  });
  // SQL demande un compte : session simulée, rien n'est écrit dans une base.
  await page.route("**/api/**", (r) => r.fulfill({ status: 503, json: {} }));
  await page.route("**/api/auth/session", (r) => r.fulfill({ json: { user: { id: "1".repeat(24), name: "Test", email: "test@example.com" }, expires: "2099-01-01" } }));
  await page.goto("/sql");
  const run = async (q: string) => {
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(q);
    await page.getByRole("button", { name: "Lancer la requête" }).click();
  };
  await run("SELECT * FROM produit");
  await expect(page.getByText("Tu voulais peut-être écrire produits")).toBeVisible();
  await run("SELECT * FROM produits");
  await expect(page.getByText("Mission réussie")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Choisir ses colonnes" })).toBeVisible();
  await expect(page.getByText("1 / 28 missions")).toBeVisible();
});
