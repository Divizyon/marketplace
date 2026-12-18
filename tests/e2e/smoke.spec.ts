import { expect, test } from "@playwright/test";

// Duman testleri. S4'te CI'da çalışmaz (ADR v8 §4.1); yerelde `npm run e2e`.

test("vitrin girişsiz açılır", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible();
});

test("oturumsuz kullanıcı Ürünlerim'e girince giriş ekranına yönlenir", async ({ page }) => {
  await page.goto("/products");
  await expect(page).toHaveURL(/\/login\?next=%2Fproducts/);
  await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
});

test("giriş ekranında form görünür", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("E-posta")).toBeVisible();
  await expect(page.getByLabel("Şifre")).toBeVisible();
  await expect(page.getByRole("button", { name: "Giriş yap" })).toBeVisible();
});
