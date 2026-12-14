import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/shared/product-status";
import { Notice } from "@/shared/ui/Notice";
import type { SimilarProductMatch } from "../types";

function statusLabel(status: string): string {
  return Object.hasOwn(PRODUCT_STATUS_LABELS, status)
    ? PRODUCT_STATUS_LABELS[status as ProductStatus]
    : status;
}

/** Benzer adlı mevcut ürünleri engellemeden uyaran bilgi kutusu (T-086 · AC-6.1.1-03). */
export function SimilarProductWarning({ matches }: { matches: SimilarProductMatch[] }) {
  if (matches.length === 0) return null;

  return (
    <Notice tone="info" role="status" title="Benzer adlı ürün bulundu">
      <p>Kayıt engellenmez; mükerrer kayıt oluşturmamak için mevcut ürünleri kontrol edin:</p>
      <ul>
        {matches.map((match) => (
          <li key={match.id}>
            {match.name} ({statusLabel(match.status)})
          </li>
        ))}
      </ul>
    </Notice>
  );
}
