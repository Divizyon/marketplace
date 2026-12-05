import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { parseListParams } from "../my-products";
import { listMyProducts } from "../queries";
import { MyProductsList } from "./MyProductsList";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/**
 * Veri çeken sunucu bileşeni; searchParams okuduğu için sayfada <Suspense> içinde kullanılır
 * (docs/kararlar.md · B-06). Yükleme hatası ile boş liste ayrı gösterilir (B-04).
 */
export async function MyProducts({
  userId,
  searchParams,
  canCreate,
}: {
  userId: string;
  searchParams: SearchParams;
  /** AC-1.1.1-09: sayfa lib/auth (canCreateProduct) ile karar verir. */
  canCreate: boolean;
}) {
  const query = await searchParams;
  const params = parseListParams(query);
  const result = await listMyProducts(userId, params);

  if (!result.ok) return <ErrorMessage message={result.error} />;
  return (
    <MyProductsList
      {...result.data}
      {...params}
      canCreate={canCreate}
      deleted={query.deleted === "1"}
    />
  );
}
