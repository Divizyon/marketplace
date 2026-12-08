import "server-only";
import type { Json } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import type { ProductStatus } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import {
  REVISION_FIELDS,
  revisionFieldKind,
  type RevisionField,
  type RevisionValues,
} from "@/shared/revision/revision-fields";
import {
  isRevisionChangedField,
  normalizeRevisionImages,
  parseRevisionImages,
  REVISION_IMAGES_FIELD,
  type RevisionChangedField,
  type RevisionChangeSet,
  type RevisionImage,
} from "./revision-images";
import { OPEN_REVISION_STATUSES, type OpenRevisionStatus } from "./revision-types";

const OPEN_COLUMNS =
  "id, product_id, status, changes, changed_fields, submitted_at, updated_at" as const;

// Ürün ekibine gösterilecek ret bilgisi; changes okunmaz.
const REJECTED_COLUMNS = "id, product_id, rejection_reason, rejected_fields, decided_at" as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ürünün açık (draft/pending) revizyonu. `updated_at`, revizyonun koşullu güncelleme sürümüdür. */
export type OpenRevision = {
  id: string;
  product_id: string;
  status: OpenRevisionStatus;
  /** Görsel listesi `images` anahtarında (revision-images.ts). */
  changes: RevisionChangeSet;
  changed_fields: RevisionChangedField[];
  submitted_at: string | null;
  updated_at: string;
};

export type RejectedRevision = {
  id: string;
  product_id: string;
  rejection_reason: string | null;
  rejected_fields: string[];
  decided_at: string | null;
};

const isRevisionField = (key: string): key is RevisionField =>
  (REVISION_FIELDS as string[]).includes(key);

/**
 * `changes` jsonb'yi ad kümesine göre okur: bilinmeyen anahtar ya da türü uymayan değer atılır.
 * `images` görsel listesi kuralıyla (revision-images.ts) okunur.
 * Veritabanındaki biçim bozulsa da ekrana yalnızca beklenen alanlar ulaşır. Atılan her anahtar
 * loglanır (yalnızca revizyon id ve anahtar; değer loglanmaz).
 */
function readChanges(revisionId: string, productId: string, json: Json): RevisionChangeSet {
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    console.error("[product-submission] readChanges: changes nesne değil", { revisionId });
    return {};
  }
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(json)) {
    if (key === REVISION_IMAGES_FIELD) {
      const images = parseRevisionImages(value, productId);
      if (images) changes[key] = images;
      else {
        console.error("[product-submission] readChanges: geçersiz görsel listesi atıldı", {
          revisionId,
        });
      }
      continue;
    }
    if (!isRevisionField(key)) {
      console.error("[product-submission] readChanges: bilinmeyen anahtar atıldı", {
        revisionId,
        key,
      });
      continue;
    }
    const valid =
      revisionFieldKind(key) === "codes"
        ? Array.isArray(value) && value.every((v) => typeof v === "string")
        : value === null || typeof value === "string";
    if (!valid) {
      console.error("[product-submission] readChanges: türü uymayan değer atıldı", {
        revisionId,
        key,
      });
      continue;
    }
    changes[key] = value;
  }
  return changes as RevisionChangeSet;
}

/**
 * Ürünün açık revizyonu (draft ya da pending); yoksa `null`. Ürün başına tek açık revizyon kuralını
 * veritabanı sağlar; `limit(1)` yalnızca güvencedir.
 * Oturumla çalışır (RLS); yetki kontrolü çağıranda `requireProductMember` ile yapılır.
 */
export async function getOpenRevision(productId: string): Promise<Result<OpenRevision | null>> {
  if (!UUID.test(productId)) return ok(null);
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_revisions")
    .select(OPEN_COLUMNS)
    .eq("product_id", productId)
    .in("status", [...OPEN_REVISION_STATUSES])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] getOpenRevision:", error.message);
    return fail("Ürünün güncellemesi şu an yüklenemiyor.");
  }
  if (!data) return ok(null);
  return ok({
    id: data.id,
    product_id: data.product_id,
    // status: check kısıtlı kolon, üretilen tipte string; sorgu yalnızca açık durumları süzer.
    status: data.status as OpenRevisionStatus,
    changes: readChanges(data.id, data.product_id, data.changes),
    changed_fields: (data.changed_fields ?? []).filter(isRevisionChangedField),
    submitted_at: data.submitted_at,
    updated_at: data.updated_at,
  });
}

/**
 * Ürünün en son geri çevrilen revizyonu; yoksa `null`. Gösterilip gösterilmeyeceğine çağıran karar
 * verir: açık revizyon varken gösterilmez (şema belgesi v1, AC-2.4.1-04).
 * `rejected_fields` süzülmez: bilinmeyen kod ekranda olduğu gibi görünür (RejectionNotice).
 */
export async function getLatestRejectedRevision(
  productId: string,
): Promise<Result<RejectedRevision | null>> {
  if (!UUID.test(productId)) return ok(null);
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_revisions")
    .select(REJECTED_COLUMNS)
    .eq("product_id", productId)
    .eq("status", "rejected")
    .order("decided_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] getLatestRejectedRevision:", error.message);
    return fail("Ürünün güncellemesi şu an yüklenemiyor.");
  }
  if (!data) return ok(null);
  return ok({
    id: data.id,
    product_id: data.product_id,
    rejection_reason: data.rejection_reason,
    rejected_fields: data.rejected_fields ?? [],
    decided_at: data.decided_at,
  });
}

const PUBLISHED_COLUMNS =
  "id, status, updated_at, slug, maturity, name, summary, description, category, platform, source, partner_id, support_email, video_url, product_technologies(technology_code), product_images(storage_key, kind, position)" as const;

/** Fark hesabı için ürünün yayındaki değerleri ve revizyona girmeyen alanları. */
export type PublishedRevisionSource = {
  id: string;
  status: ProductStatus;
  /** Ürünün sürümü; olgunluk kaydı buna koşulludur (Ö-2). Revizyonun sürümü değildir. */
  updated_at: string;
  /** Revizyona girmez; doğrulamada yayındaki değer kullanılır. */
  slug: string | null;
  /** Revizyona girmez; ayrı ve incelemesiz yazılır. */
  maturity: string | null;
  values: RevisionValues;
  /** Yayındaki görsel listesi (kanonik sıra); revizyonda önerilen listeyle karşılaştırılır. */
  images: RevisionImage[];
};

export type PublishedRevisionLookup =
  { kind: "found"; product: PublishedRevisionSource } | { kind: "not_found" };

/**
 * Ürünün `products`, `product_technologies` ve `product_images`'taki (her zaman yayındaki sürüm) değerleri.
 * Silinmiş ya da bulunamayan ürün `not_found`. Durum burada süzülmez; çağıran `published`
 * olduğunu denetler. Oturumla çalışır (RLS); yetki kontrolü çağıranda yapılır.
 */
export async function getPublishedRevisionValues(
  productId: string,
): Promise<Result<PublishedRevisionLookup>> {
  if (!UUID.test(productId)) return ok({ kind: "not_found" });
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select(PUBLISHED_COLUMNS)
    .eq("id", productId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error) {
    console.error("[product-submission] getPublishedRevisionValues:", error.message);
    return fail("Ürün şu an yüklenemiyor.");
  }
  if (!data) return ok({ kind: "not_found" });
  return ok({
    kind: "found",
    product: {
      id: data.id,
      // status: check kısıtlı kolon, üretilen tipte string (listMyProducts'taki not).
      status: data.status as ProductStatus,
      updated_at: data.updated_at,
      slug: data.slug,
      maturity: data.maturity,
      values: {
        name: data.name,
        summary: data.summary,
        description: data.description,
        category: data.category,
        platform: data.platform,
        source: data.source,
        partner_id: data.partner_id,
        support_email: data.support_email,
        video_url: data.video_url,
        technologies: (data.product_technologies ?? []).map((t) => t.technology_code),
      },
      images: normalizeRevisionImages(
        (data.product_images ?? []).map((i) => ({
          storage_key: i.storage_key,
          // kind: check kısıtlı kolon, üretilen tipte string (docs/kararlar.md · B-16).
          kind: i.kind as RevisionImage["kind"],
          position: i.position,
        })),
      ),
    },
  });
}
