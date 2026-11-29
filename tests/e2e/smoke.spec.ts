import { expect, test } from "@playwright/test";

// Duman testleri. S4'te CI'da çalışmaz (ADR v8 §4.1); yerelde `npm run test:e2e`.

test("vitrin girişsiz açılır", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Vitrin" })).toBeVisible();
});

test("oturumsuz kullanıcı Ürünlerim'e girince giriş ekranına yönlenir", async ({ page }) => {
  await page.goto("/products");
  await expect(page).toHaveURL(/\/login\?next=%2Fproducts/);
  await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
});
