/**
 * ⚠️ TAHMİNİ İMZALAR — bağlantı fonksiyonları (T-009 · US-1.2.2)
 *
 * Bu fonksiyonlar veritabanında ve `lib/database.types.ts`'te HENÜZ YOK; `divizyon-veri`'de
 * `update_draft_product` kalıbında gelmeleri gerekiyor: `security definer`, kullanıcı içeride
 * `auth.uid()` ile alınır. Uygulama `product_links` ve `products` tablolarına doğrudan YAZMAZ.
 * Adlar, parametreler ve dönüş tipleri TAHMİNDİR; `p_links` jsonb olarak gider (Metin, 5 Ara).
 *
 * save_product_links(p_product_id uuid, p_updated_at timestamptz, p_links jsonb, p_video_url text)
 *   → timestamptz (yeni sürüm) ya da null
 *   - bağlantıları (her türden en fazla 1, birincil anahtar product_id + link_type) ve
 *     `products.video_url`'i tek işlemde değiştirir; listede olmayan bağlantı silinir
 *   - koşul: durum draft ya da unpublished (yayındaki ürün revizyon akışıyla · AC-1.2.2-06, T-006),
 *     silinmemiş, `updated_at` eşit, ürün ekibi üyeliği; tutmazsa null döner
 *   - adresi değişen bağlantının `check_status` ve `checked_at`'i boşaltılır (B-15: "kontrol edilmedi")
 *   - `products.updated_at` yenilenir; değişiklik `activity_log`'a yazılır
 *   - p_links öğesi: `{ "link_type": text, "title": text, "url": text }`
 *
 * record_link_check(p_product_id uuid, p_link_type text, p_url text, p_status text)
 *   → timestamptz (`checked_at`) ya da null
 *   - `check_status = p_status` ('ok' | 'failed'), `checked_at = now()` yazar
 *   - yalnızca bağlantının adresi hâlâ `p_url` ise yazar (kontrol sürerken adres değiştiyse eski
 *     sonuç yeni adrese yazılmaz) ve kullanıcı ürün ekibindeyse; aksi halde null
 *   - ürün durumu ve sürümü (`updated_at`) değişmez: kontrol bir düzenleme değildir
 *
 * `npm run db:types` gerçek imzaları getirince `DatabaseWithLinkFunctions` tipi ve cast silinir;
 * imza farklıysa derleyici yalnızca bu dosyayı gösterir.
 */
import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";
import type { createClient } from "@/lib/supabase/server";
import type { LinkCheckStatus, ProductLinkInput, ProductLinksDraft } from "./links-types";

export type SaveProductLinksArgs = {
  p_product_id: string;
  p_updated_at: string;
  p_links: Json;
  p_video_url: string | null;
};

export type RecordLinkCheckArgs = {
  p_product_id: string;
  p_link_type: string;
  p_url: string;
  p_status: LinkCheckStatus;
};

type DatabaseWithLinkFunctions = Omit<Database, "marketplace"> & {
  marketplace: Omit<Database["marketplace"], "Functions"> & {
    // save_product_links artık üretilen tipte var, ama üretici parametreyi nullable yazmaz:
    // p_video_url null gidebilmesi için gerçek imza buradakiyle değiştirilir. record_link_check henüz yok.
    Functions: Omit<Database["marketplace"]["Functions"], "save_product_links"> & {
      save_product_links: { Args: SaveProductLinksArgs; Returns: string | null };
      record_link_check: { Args: RecordLinkCheckArgs; Returns: string | null };
    };
  };
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

function marketplace(supabase: ServerClient) {
  // Gerçek tipler gelince bu cast kalkar (dosya başındaki nota bakın).
  return (supabase as unknown as SupabaseClient<DatabaseWithLinkFunctions>).schema("marketplace");
}

export type SaveLinksResult =
  | { ok: true; updated_at: string }
  /** Fonksiyon `null` döndü: durum, silinme, sürüm ya da üyelik koşulu tutmadı. */
  | { ok: false; kind: "conflict" }
  | { ok: false; kind: "rpc"; error: PostgrestError };

export async function saveProductLinks(
  supabase: ServerClient,
  current: { id: string; updated_at: string },
  draft: ProductLinksDraft,
): Promise<SaveLinksResult> {
  const links: ProductLinkInput[] = draft.links.map(({ link_type, title, url }) => ({
    link_type,
    title,
    url,
  }));
  const { data, error } = await marketplace(supabase).rpc("save_product_links", {
    p_product_id: current.id,
    p_updated_at: current.updated_at,
    p_links: links,
    p_video_url: draft.video_url,
  });
  if (error) return { ok: false, kind: "rpc", error };
  if (!data) return { ok: false, kind: "conflict" };
  return { ok: true, updated_at: data };
}

export type RecordCheckResult =
  | { ok: true; checked_at: string }
  /** Adres değişmiş ya da kayıt yazılamadı (koşul tutmadı); sonuç yazılmadı. */
  | { ok: false; kind: "stale" }
  | { ok: false; kind: "rpc"; error: PostgrestError };

export async function recordLinkCheck(
  supabase: ServerClient,
  args: RecordLinkCheckArgs,
): Promise<RecordCheckResult> {
  const { data, error } = await marketplace(supabase).rpc("record_link_check", args);
  if (error) return { ok: false, kind: "rpc", error };
  if (!data) return { ok: false, kind: "stale" };
  return { ok: true, checked_at: data };
}
