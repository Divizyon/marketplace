import { expect, test } from "@playwright/test";

// AC-3.3.2-01 (çevrimdışı kısmı). Vitrin hata görünümü gerektirir: sunucuyu ulaşılamayan bir
// Supabase adresiyle başlat, ör. `NEXT_PUBLIC_SUPABASE_URL=https://example.invalid npm run e2e`.
// Hata görünümü yoksa (veritabanı erişilebilir) test atlanır. Veritabanına yazmaz.

test("çevrimdışıyken Yeniden Dene sayfadan çıkarmaz, bağlantı dönünce bir kez dener", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const retry = page.getByRole("button", { name: "Yeniden Dene" });
  test.skip(!(await retry.isVisible()), "Vitrin hata görünümü yok (veritabanı erişilebilir)");

  const document_navigations: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && !request.url().includes("_rsc")) {
      document_navigations.push(request.url());
    }
  });

  await context.setOffline(true);

  await expect(page.getByRole("status")).toContainText("Bağlantı yok");
  await expect(retry).toBeDisabled();
  await retry.click({ force: true });
  await expect(page.getByRole("heading", { name: "Vitrin" })).toBeVisible();
  expect(document_navigations).toEqual([]);

  const refetch = page.waitForRequest((request) => request.url().includes("_rsc"));
  await context.setOffline(false);
  await refetch;

  await expect(page.getByText("Bağlantı yok")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Vitrin" })).toBeVisible();
});
