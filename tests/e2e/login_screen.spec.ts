import { expect, test } from "@playwright/test";

test.describe("Giriş ekranı", () => {
  test("tam ekran açılır, kenar çubuğu ve sekme çubuğu görünmez", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Ana menü" })).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Sekmeler" })).toBeHidden();
  });

  test("next parametresi forma taşınır", async ({ page }) => {
    await page.goto("/login?next=%2Fsaved");
    await expect(page.locator('input[name="next"]')).toHaveValue("/saved");
  });

  test("dış adrese giden next ürünlerime çevrilir", async ({ page }) => {
    for (const bad of ["https://kotu.site", "//kotu.site", "/%09/kotu.site", "/login"]) {
      await page.goto(`/login?next=${encodeURIComponent(bad)}`);
      await expect(page.locator('input[name="next"]')).toHaveValue("/products");
    }
  });

  test("Geri dön doğrudan açılışta vitrine götürür", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "← Geri dön" }).click();
    await expect(page).toHaveURL("/");
  });

  test("Geri dön siteden gelindiyse önceki sayfaya döner", async ({ page }) => {
    // Site içi bağlantıyla gelinir: Next Link geçişinde document.referrer değişmez.
    await page.goto("/categories");
    await page.getByRole("link", { name: "Giriş yap" }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.getByRole("link", { name: "← Geri dön" }).click();
    await expect(page).toHaveURL(/\/categories$/);
  });
});
