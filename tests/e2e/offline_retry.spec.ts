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
  await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible();
  expect(document_navigations).toEqual([]);

  const refetch = page.waitForRequest((request) => request.url().includes("_rsc"));
  await context.setOffline(false);
  await refetch;

  await expect(page.getByText("Bağlantı yok")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible();
});

test("vitrin isteğinin yanıtı bağlantıda kaybolursa Yeniden Dene aynı belgede çalışır", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("[data-showcase-content]").waitFor();
  const category = page.getByRole("group", { name: "Kategori" }).getByRole("checkbox").first();
  test.skip(!(await category.isVisible()), "Vitrin kategorileri erişilebilir olmalı");
  const code = await category.getAttribute("value");
  if (!code) throw new Error("Kategori kodu bulunamadı.");
  const expected = new URLSearchParams({ category: code });
  const document_requests: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      document_requests.push(request.url());
    }
  });
  let lost_response = false;
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const showcase_request =
        (request.method() === "POST" && request.headers()["next-action"]) ||
        (request.headers().rsc === "1" && url.searchParams.get("category") === code);
      if (lost_response || !showcase_request) {
        await route.continue();
        return;
      }
      lost_response = true;
      await route.fetch();
      await route.abort("internetdisconnected");
    },
  );

  await category.check();
  const retry = page.getByRole("button", { name: "Yeniden Dene" });
  await expect(retry).toBeVisible();
  expect(lost_response).toBe(true);
  await expect(category).toBeChecked();
  expect(new URL(page.url()).search).toBe("");

  await retry.click();
  await expect(page).toHaveURL((url) => url.search === `?${expected}`);
  await expect(retry).toHaveCount(0);
  await expect(category).toBeChecked();
  await page.goBack();
  await expect(category).not.toBeChecked();
  expect(document_requests).toEqual([]);
});
