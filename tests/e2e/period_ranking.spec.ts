import { expect, test } from "@playwright/test";

// Vitrin dönem bölümleri: kapaklı ürün kartları (T-179).

test("ilk dönemin kartında kapak görünür, numara yoktur, kart zeminden ayrışır", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("[data-product-card]").first();
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  await expect(page.locator("[data-rank]")).toHaveCount(0);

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

test("tekerlekle kaydırdıktan sonra da duran farenin altındaki kart belirgin büyür (T-183)", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("[data-product-card]").first();
  await card.scrollIntoViewIfNeeded();
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + 150, box.y + 100);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 40);
  const peek = page.locator("[data-product-peek]");
  await expect(peek).toBeVisible();
  await expect.poll(async () => (await peek.boundingBox())!.width / box.width).toBeGreaterThan(1.3);
});

test("bilgi kartı içerik alanında kalır: kenar menüsünü ve üst çubuğu örtmez (T-183)", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("[data-product-card]").first();
  await card.evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.mouse.wheel(0, -90);
  await card.hover();
  const peek = page.locator("[data-product-peek]");
  await expect(peek).toBeVisible();
  await page.waitForTimeout(600);
  const box = (await peek.boundingBox())!;
  const main = (await page.locator("main").boundingBox())!;
  const bar = await page.evaluate(
    () => document.querySelector("main")!.previousElementSibling!.getBoundingClientRect().bottom,
  );
  expect(box.x).toBeGreaterThanOrEqual(main.x);
  expect(box.x + box.width).toBeLessThanOrEqual(main.x + main.width);
  expect(box.y).toBeGreaterThanOrEqual(bar);
});

test("dönem sayfalara bölünür: 2. sayfa başka ürünler gösterir, dönem başlığı ekranda kalır", async ({
  page,
}) => {
  await page.goto("/");
  const pages = page.getByRole("navigation", { name: / sayfaları$/ }).first();
  const period = page.locator('section[aria-labelledby^="period-"]', { has: pages }).first();
  const cards = period.locator("[data-product-card]");
  await expect(cards).toHaveCount(12);
  const first = await cards.first().getAttribute("href");
  await pages.getByRole("button", { name: "Sayfa 2" }).click();
  await expect(cards.first()).not.toHaveAttribute("href", first!);
  await expect(period.getByRole("heading", { level: 3 })).toBeInViewport();
});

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
