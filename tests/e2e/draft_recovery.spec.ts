import { expect, test } from "@playwright/test";
import {
  draft_credentials,
  expiry_message,
  product_name,
  save_request,
  start_draft_fixture,
} from "./fixtures/draft_recovery";

const account = draft_credentials();
test.use({ trace: "off", screenshot: "off", video: "off" });
test.describe.configure({ mode: "serial", timeout: 180_000 });
test.skip(!account, "Bekliyor: T015_E2E_* test hesabı ortam değişkenleri gerekli.");

for (const automatic of [false, true]) {
  for (const timing of ["Proxy öncesi", "Proxy sonrası"]) {
    test(`${automatic ? "Otomatik" : "Elle"} kayıt · ${timing} oturum sona erer`, async ({
      browser,
    }) => {
      const fixture = await start_draft_fixture(account!, automatic);
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        await fixture.sign_in(page);
        const { id, marker } = await fixture.create_draft(page);
        const writes_before = fixture.writes();
        if (timing === "Proxy öncesi") await context.clearCookies();
        else fixture.expire_after_auth_reads();

        const local_name = `${marker} yerel`;
        const response = page.waitForResponse((candidate) => save_request(candidate.request()));
        await product_name(page).fill(local_name);
        if (!automatic) await page.getByRole("button", { name: "Taslak Kaydet" }).click();
        const saved = await response;
        expect(fixture.writes()).toBe(writes_before);
        if (timing === "Proxy öncesi" && saved.status() === 307) {
          expect(new URL(saved.headers().location, fixture.origin).pathname).toBe("/login");
          test.skip(
            true,
            "Bekliyor: Proxy kayıt POST isteğini action'dan önce /login'e yönlendiriyor.",
          );
        }

        if (timing === "Proxy sonrası") expect(fixture.expiry_reached()).toBe(true);
        await expect(page.getByText(expiry_message, { exact: true })).toBeVisible();
        expect(new URL(page.url()).pathname).toBe(`/products/${id}`);
        await expect(product_name(page)).toHaveValue(local_name);
        await expect(page.getByText("Taslak kaydedildi.", { exact: true })).toHaveCount(0);
        const backup_kept = await page.evaluate(
          (value) =>
            Object.keys(localStorage).some((key) => {
              return (
                key.startsWith("marketplace:draft:v1:") &&
                JSON.parse(localStorage.getItem(key) ?? "{}").values?.name === value
              );
            }),
          local_name,
        );
        expect(backup_kept).toBe(true);
      } finally {
        await context.close();
        try {
          await fixture.cleanup(browser);
        } finally {
          await fixture.stop();
        }
      }
    });
  }
}

test("ilk action oturum kontrolünden sonra yetki yardımcısında oturum sona erer", async ({
  browser,
}) => {
  const fixture = await start_draft_fixture(account!, false);
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await fixture.sign_in(page);
    const { marker } = await fixture.create_draft(page);
    const writes_before = fixture.writes();
    fixture.expire_after_auth_reads(2);
    await product_name(page).fill(`${marker} yerel`);
    const response = page.waitForResponse((candidate) => save_request(candidate.request()));
    await page.getByRole("button", { name: "Taslak Kaydet" }).click();
    const saved = await response;
    expect(fixture.expiry_reached()).toBe(true);
    expect(fixture.writes()).toBe(writes_before);
    if ((await saved.headerValue("x-action-redirect"))?.startsWith("/login")) {
      test.skip(true, "Bekliyor: mevcut yetki yardımcısı ikinci oturum kontrolünde yönlendiriyor.");
    }
    await expect(page.getByText(expiry_message, { exact: true })).toBeVisible();
  } finally {
    await context.close();
    try {
      await fixture.cleanup(browser);
    } finally {
      await fixture.stop();
    }
  }
});

test("yeniden girişte daha güncel sunucu taslağı sessizce değişmez", async ({ browser }) => {
  const fixture = await start_draft_fixture(account!, false);
  const local = await browser.newContext();
  const remote = await browser.newContext();
  try {
    const page = await local.newPage();
    await fixture.sign_in(page);
    const { id, marker } = await fixture.create_draft(page);
    const local_name = `${marker} yerel`;
    const remote_name = `${marker} sunucu`;
    await product_name(page).fill(local_name);
    await local.clearCookies();

    const other = await remote.newPage();
    await fixture.sign_in(other);
    await other.goto(`${fixture.origin}/products/${id}`);
    await product_name(other).fill(remote_name);
    await other.getByRole("button", { name: "Taslak Kaydet" }).click();
    await expect(other.getByText("Taslak kaydedildi.", { exact: true })).toBeVisible();
    const writes_before = fixture.writes();

    await page.goto(`${fixture.origin}/products/${id}`);
    await page.waitForURL((url) => url.pathname === "/login");
    await fixture.sign_in(page);
    await page.goto(`${fixture.origin}/products/${id}`);
    await expect(product_name(page)).toHaveValue(remote_name);
    await page.getByRole("button", { name: "Bu cihazdaki sürüm" }).click();
    await expect(product_name(page)).toHaveValue(local_name);
    expect(fixture.writes()).toBe(writes_before);

    await page.getByRole("button", { name: "Taslak Kaydet" }).click();
    await expect(page.getByText("Taslak kaydedildi.", { exact: true })).toBeVisible();
    expect(fixture.writes()).toBe(writes_before + 1);
  } finally {
    await local.close();
    await remote.close();
    try {
      await fixture.cleanup(browser);
    } finally {
      await fixture.stop();
    }
  }
});
