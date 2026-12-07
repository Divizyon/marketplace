import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { getProductStatusBar } from "../queries";
import { StatusBar } from "./StatusBar";

/**
 * Durum çubuğunu okuyan sunucu bileşeni. Sayfa `<Suspense>` içinde, oturum ve ürün ekibi
 * üyeliği (`requireProductMember`) kontrolünden sonra çağırır; gerekçeler yalnızca ekibe gider.
 */
export async function ProductStatusBar({ productId }: { productId: string }) {
  const result = await getProductStatusBar(productId);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (!result.data) return null;
  return <StatusBar data={result.data} />;
}
