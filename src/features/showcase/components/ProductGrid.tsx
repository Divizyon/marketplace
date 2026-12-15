import type { ReactNode } from "react";
import layout from "@/shared/ui/layout.module.css";
import { load_showcase_grid } from "../grid-actions";
import { ProductGridContent } from "./ProductGridContent";
import { ProductGridView } from "./ProductGridView";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** İlk adres sunucuda okunur; böylece betik kapalıyken form ve sonuçlar da çalışır. */
export async function ProductGrid({
  searchParams,
  intro,
}: {
  searchParams: SearchParams;
  /** Listenin üstündeki alan (koleksiyonlar, T-130); arama, filtre ya da sonraki sayfada gizlenir. */
  intro?: ReactNode;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry !== undefined) params.append(key, entry);
    }
  }

  const initial = await load_showcase_grid(params.toString());
  if (!initial.ok) {
    return (
      <div className={layout.stack} data-showcase-content>
        <ProductGridView result={initial} />
      </div>
    );
  }
  return <ProductGridContent initial={initial.data} intro={intro} />;
}
