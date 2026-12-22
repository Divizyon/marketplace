import { expect, test } from "@playwright/test";

// Vitrin dönem bölümleri: numaralı, kapaklı ürün kartları (T-179).

test("ilk dönemin ilk kartında kapak ve sıra numarası görünür, kart zeminden ayrışır", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("[data-product-card]").first();
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  await expect(card.locator("[data-rank]")).toHaveText("1");

  const cover = await card.locator("[data-card-cover]").boundingBox();
  expect(cover!.width / cover!.height).toBeCloseTo(3, 1);

  const background = (node: Element) => getComputedStyle(node).backgroundColor;
  expect(await card.evaluate(background)).not.toBe(await page.locator("body").evaluate(background));
});

for (const selector of ["[data-product-card]", "[data-product-tile]"]) {
  test(`${selector}: üzerine gelince kart büyür ve gölgesi derinleşir (T-182)`, async ({
    page,
  }) => {
    await page.goto("/");
    const card = page.locator(selector).first();
    await card.scrollIntoViewIfNeeded();
    const style = (node: Element) => {
      const { transform, boxShadow } = getComputedStyle(node);
      return { transform, boxShadow };
    };
    const before = await card.evaluate(style);
    expect(before.transform).toBe("none");

    await card.hover();
    await expect(card).toHaveCSS("transform", "matrix(1.03, 0, 0, 1.03, 0, 0)");
    expect((await card.evaluate(style)).boxShadow).not.toBe(before.boxShadow);
  });

  test(`${selector}: azaltılmış harekette büyümez (T-182)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const card = page.locator(selector).first();
    await card.scrollIntoViewIfNeeded();
    await card.hover();
    await page.waitForTimeout(400);
    await expect(card).toHaveCSS("transform", "none");
  });
}

for (const selector of ["[data-product-card]", "[data-product-tile]"]) {
  test(`${selector}: 1,5 sn durunca bilgi kartı açılır, tıklama ürün sayfasını açar (T-183)`, async ({
    page,
  }) => {
    await page.goto("/");
    const card = page.locator(selector).first();
    await card.scrollIntoViewIfNeeded();
    const href = await card.getAttribute("href");
    const peek = page.locator("[data-product-peek]");

    await card.hover();
    await page.waitForTimeout(1000);
    await expect(peek).toHaveCount(0);
    await expect(peek).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(peek).toHaveCount(0);

    await page.mouse.move(0, 0);
    await card.hover();
    await expect(peek).toBeVisible();
    await peek.getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });
}

test("karta hemen tıklayınca bilgi kartı beklenmeden ürün sayfası açılır (T-183)", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("[data-product-card]").first();
  await card.scrollIntoViewIfNeeded();
  const href = await card.getAttribute("href");
  await card.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});
