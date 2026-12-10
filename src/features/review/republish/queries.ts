import "server-only";
import { requireProgramTeam } from "@/lib/auth/permissions";
import type { Json } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import {
  PAST_REJECTION_LIMIT,
  type LastPublishedAt,
  type PastRejection,
  type PastUnpublish,
  type ResubmissionInfo,
} from "./types";

/**
 * Yeniden gönderim ve yeniden yayın okumaları (T-026). Kullanıcının oturumuyla yapılır (RLS:
 * `activity_log` Program Ekibi'ne `activity_log/read` izniyle açıktır).
 *
 * `activity_log.details` biçimleri (divizyon-veri):
 *  - `submitted`   : `{ previous_status, submitted_at_utc, previous_rejection_reason?, ... }` (#157)
 *  - `unpublished` : `{ reason }` (unpublish_product.sql)
 *  - `rejected`    : `{ reason, rejected_fields }` (product_rejection.sql)
 *  - `published`   : `{ partner_id, partner_approved }` (#129); güncel yayın zamanı `created_at`'tir.
 *
 * #157 ortak dev'de; `submitted` ve `unpublished` anahtarları birleşme commit'i 6a5c389 ile uyumlu.
 * TODO(T-026): #129 dev'e uygulanıp tipler yeniden üretilince `published` okuması gerçek ortamda
 * doğrulanır.
 */

const READ_FAILED = "Yeniden gönderim bilgisi şu an okunamadı.";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** `details` nesnesinden metin alanı; nesne değilse ya da alan metin değilse `null`. */
function detail_string(details: Json | null, key: string): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const value = details[key];
  return typeof value === "string" ? value : null;
}

function activity_log(supabase: ServerClient) {
  return supabase.schema("marketplace").from("activity_log");
}

/**
 * İncelemedeki ürün yayından kaldırılmış bir üründen mi geldi? Ürün `pending_review` iken son
 * `submitted` kaydı geçerli başvurudur; giriş durumu `details.previous_status` alanındadır (#157).
 * Yeniden gönderimse son kaldırma ve önceki geri çevirme kayıtları da okunur.
 *
 * Önceki geri çevirmeler yalnızca son `unpublished` kaydından sonraki (`created_at >` son kaldırma)
 * `rejected` kayıtlarıdır; ilk yayın öncesi retler gösterilmez, işlem geçmişinde kalır. Kaldırma
 * kaydı yoksa liste boştur (Yankı kararı, #76).
 */
export async function get_resubmission_info(product_id: string): Promise<Result<ResubmissionInfo>> {
  await requireProgramTeam();
  const supabase = await createClient();

  const { data: product, error: product_error } = await supabase
    .schema("marketplace")
    .from("products")
    .select("status")
    .eq("id", product_id)
    .eq("is_deleted", false)
    .maybeSingle();
  if (product_error) {
    console.error("[review] republish · products:", product_error.message);
    return fail(READ_FAILED);
  }
  if (!product || product.status !== "pending_review") return ok({ is_resubmission: false });

  const { data: submitted, error: submitted_error } = await activity_log(supabase)
    .select("details")
    .eq("product_id", product_id)
    .eq("action", "submitted")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (submitted_error) {
    console.error("[review] republish · activity_log submitted:", submitted_error.message);
    return fail(READ_FAILED);
  }
  if (detail_string(submitted?.details ?? null, "previous_status") !== "unpublished") {
    return ok({ is_resubmission: false });
  }

  const unpublished = await activity_log(supabase)
    .select("details, created_at")
    .eq("product_id", product_id)
    .eq("action", "unpublished")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (unpublished.error) {
    console.error("[review] republish · activity_log unpublished:", unpublished.error.message);
    return fail(READ_FAILED);
  }
  if (!unpublished.data) return ok({ is_resubmission: true, unpublish: null, rejections: [] });

  const unpublish: PastUnpublish = {
    reason: detail_string(unpublished.data.details, "reason"),
    unpublished_at: unpublished.data.created_at,
  };

  const rejected = await activity_log(supabase)
    .select("details, created_at")
    .eq("product_id", product_id)
    .eq("action", "rejected")
    .gt("created_at", unpublish.unpublished_at)
    .order("id", { ascending: false })
    .limit(PAST_REJECTION_LIMIT);
  if (rejected.error) {
    console.error("[review] republish · activity_log rejected:", rejected.error.message);
    return fail(READ_FAILED);
  }

  const rejections: PastRejection[] = (rejected.data ?? []).map((row) => ({
    reason: detail_string(row.details, "reason"),
    rejected_at: row.created_at,
  }));

  return ok({ is_resubmission: true, unpublish, rejections });
}

/**
 * "Son yayın" sayılan işlem kodları (divizyon-veri main): ilk yayın ve yeniden yayın `published`
 * (product_approval.sql), revizyon onayı `revision_approved` (product_approval.sql), arşivden
 * yayına alma `unarchived` (archive_product.sql). TS-F2.3-008.
 */
export const LAST_PUBLISHED_ACTIONS = ["published", "revision_approved", "unarchived"] as const;

/**
 * Güncel yayın tarih-saati: `LAST_PUBLISHED_ACTIONS` kayıtlarının en yenisi; `products.published_at`
 * ise ilk yayını korur (#129). Ürün başına en yeni kayıt seçilir (PostgREST'te `distinct on` yok).
 * Kaydı olmayan ürün sonuçta yer almaz.
 * shortcut: liste sayfalamasız olduğu için kimlikler tek `in` filtresinde gider.
 */
export async function get_last_published_at(
  product_ids: string[],
): Promise<Result<LastPublishedAt>> {
  await requireProgramTeam();
  if (product_ids.length === 0) return ok({});

  const supabase = await createClient();
  const last: LastPublishedAt = {};
  const remaining = new Set(product_ids);
  let cursor: { created_at: string; id: number } | undefined;

  while (remaining.size > 0) {
    const query = activity_log(supabase)
      .select("id, product_id, created_at")
      .in("action", [...LAST_PUBLISHED_ACTIONS])
      .in("product_id", [...remaining])
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100);
    if (cursor) {
      query.or(
        `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
      );
    }

    const { data, error } = await query;
    if (error) {
      console.error("[review] republish · activity_log son yayın:", error.message);
      return fail("Yayın tarihleri şu an okunamadı.");
    }

    cursor = data.at(-1);
    if (!cursor) break;
    for (const row of data) {
      if (remaining.delete(row.product_id)) last[row.product_id] = row.created_at;
    }
  }
  return ok(last);
}
