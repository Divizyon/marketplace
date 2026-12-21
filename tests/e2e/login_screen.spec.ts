import { expect, test, type Page } from "@playwright/test";
import { draft_credentials } from "./fixtures/draft_recovery";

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

// T-162: girişsiz Kaydet/Beğen → /login → giriş → aynı ürün sayfası, işlem otomatik tamamlanır.
// Test hesabı (T015_E2E_*) yoksa atlanır; hesap ürün ekibi üyesi olmayan bir yayında ürün görmelidir.
const account = draft_credentials();

async function first_product_path(page: Page) {
  await page.goto("/");
  const href = await page.locator('a[href^="/showcase/"]').first().getAttribute("href");
  if (!href) throw new Error("Vitrinde ürün yok.");
  return href.split(/[?#]/)[0]!;
}

async function sign_in_from_product(page: Page, path: string, action: "Kaydet" | "Beğen") {
  await page.goto(path);
  await page.getByRole("button", { name: action, exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("E-posta").fill(account!.email);
  await page.getByLabel("Şifre").fill(account!.password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
}

test.describe("Giriş sonrası otomatik işlem (T-162)", () => {
  test.skip(!account, "Bekliyor: T015_E2E_* test hesabı ortam değişkenleri gerekli.");

  test("Kaydet: girişten sonra aynı ürün sayfası, Kaydedildi görünür, parametre silinir", async ({
    page,
  }) => {
    const path = await first_product_path(page);
    await sign_in_from_product(page, path, "Kaydet");

    await expect(page.getByRole("button", { name: "Kaydedildi" })).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === path && url.search === "");
    await page.reload();
    await expect(page.getByRole("button", { name: "Kaydedildi" })).toBeVisible();
  });

  test("Beğen: girişten sonra aynı ürün sayfası, Beğendin görünür, parametre silinir", async ({
    page,
  }) => {
    const path = await first_product_path(page);
    await sign_in_from_product(page, path, "Beğen");

    const liked = page.getByRole("button", { name: "Beğendin" });
    await expect(liked).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === path && url.search === "");
    await page.reload();
    await expect(liked).toBeVisible();
    // Ortak dev verisini temiz bırak: test beğenisini geri al.
    await liked.click();
    await expect(page.getByRole("button", { name: "Beğen", exact: true })).toBeVisible();
  });
});
