import { AppIcon } from "@/shared/product-card/AppIcon";

/**
 * Listelerdeki küçük ürün ikonu: vitrinle aynı ikon (kapaktan kırpılmış ya da baş harf).
 * Ürün adı yanında yazıldığı için görsel süstür.
 */
export function SelectionProductThumb({
  name,
  coverUrl,
}: {
  name: string;
  coverUrl: string | null;
}) {
  return <AppIcon name={name} coverUrl={coverUrl} size="sm" />;
}
