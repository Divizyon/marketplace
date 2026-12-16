import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { VisitChannel } from "./access-channel";

/**
 * Koleksiyon erişim sayacı (T-132 · US-8.2.4). Ziyaretçi oturumsuzdur: `record_collection_access`
 * anon'a açıktır ve yalnızca yayındaki koleksiyonu sayar. Sayım anonimdir: kanal ve gün; IP, çerez
 * ya da kimlik tutulmaz, loglanmaz. Hata ziyaretçiyi etkilemez, yalnızca kaydedilir.
 */
export async function record_access(
  collection_id: string,
  access: { channel: VisitChannel } | { product_id: string },
): Promise<void> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.schema("marketplace").rpc("record_collection_access", {
      p_collection_id: collection_id,
      ...("product_id" in access
        ? { p_product_id: access.product_id }
        : { p_channel: access.channel }),
    });
    if (error) console.error("[collection] erişim sayılamadı:", error.code, error.message);
  } catch (error) {
    console.error("[collection] erişim sayılamadı:", error instanceof Error ? error.message : "");
  }
}
