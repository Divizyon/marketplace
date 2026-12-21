import "server-only";
import { MATURITY_LABELS } from "@/shared/product-status";
import { listPublishedProducts, listPublicCoverUrls, listShowcaseCategories } from "../queries";

async function read_products() {
  const [page, categories] = await Promise.all([listPublishedProducts(), listShowcaseCategories()]);
  if (!page.ok || !categories.ok || !page.data.products.length) return [];

  const products = page.data.products;
  const covers = await listPublicCoverUrls(products.map(({ id }) => id));
  if (!covers.ok) return [];

  const labels = new Map(categories.data.map(({ value, label }) => [value, label]));
  return products.flatMap(({ id, name, category, maturity }) => {
    const url = covers.data.get(id);
    if (!url) return [];
    return [
      {
        id,
        name,
        url,
        category: labels.get(category) ?? "",
        maturity: maturity ? MATURITY_LABELS[maturity] : "",
      },
    ];
  });
}

// Dekoratif içerik yavaşsa formun yanıt akışını açık tutma.
export async function load_login_products() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read_products(),
      new Promise<never[]>((resolve) => {
        timer = setTimeout(() => resolve([]), 3000);
      }),
    ]);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
