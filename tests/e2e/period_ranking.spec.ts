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
