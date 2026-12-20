import "server-only";
import { parseRevisionLinks } from "@/shared/revision/revision-links-schema";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { listUnitCategories } from "@/shared/units/server";

/**
 * Karar için sunucu tarafı okumalar (T-020 / T-021). Kullanıcının oturumuyla yapılır (RLS).
 * Aday okumaları yetkiyi kontrol etmiş action'lardan çağrılır; dışa açık okuma
 * (`get_last_rejection`) yetkiyi kendisi kontrol eder.
 */

export type CandidateLink = { link_type: string; url: string };

/**
 * Video kanıtı için ürün bilgisi (T-157, divizyon-veri #308): kategorinin birimi ve `video_url`.
 * İlk yayında ürünün kayıtlı değerleri; revizyon onayında revizyon uygulandıktan sonraki değerler
 * (revizyon `category` ya da `video_url` öneriyorsa onlar, yoksa yayındakiler). İmzalanan adres budur.
 */
export type CandidateVideo = {
  /** `categories.unit`; bilinmiyorsa `null` (Yazılım sayılır). */
  unit: string | null;
  video_url: string | null;
};

export type PublishCandidate =
  | { kind: "not_found" }
  | {
      kind: "found";
      status: string;
      updated_at: string;
      name?: string | null;
      slug?: string | null;
      links: CandidateLink[];
      video: CandidateVideo;
    };

export type RevisionCandidate =
  | { kind: "not_found" }
  | {
      kind: "found";
      product_id: string;
      revision_status: string;
      revision_updated_at: string;
      product_status: string;
      /** Ürünün onay öncesi sürüm metni (kanıt mesajının 4. satırı). */
      product_updated_at: string;
      product_name?: string | null;
      product_slug?: string | null;
      links: CandidateLink[];
      video: CandidateVideo;
    };

const READ_FAILED = "Başvuru şu an okunamadı. Biraz sonra tekrar deneyin.";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function read_links(
  supabase: ServerClient,
  product_id: string,
): Promise<CandidateLink[] | null> {
  const { data, error } = await supabase
    .schema("marketplace")
    .from("product_links")
    .select("link_type, url")
    .eq("product_id", product_id);
  if (error) {
    console.error("[review] decision · product_links:", error.message);
    return null;
  }
  return data;
}

/**
 * Revizyon alanı öneriyorsa (`changes[key]`, metin ya da null) onun değeri, önermiyorsa yayındaki
 * değer: onaydan sonra geçerli olacak hâl (T-157).
 */
function revision_value(
  changes: unknown,
  key: "category" | "video_url",
  published: string | null,
): string | null {
  if (changes === null || typeof changes !== "object" || Array.isArray(changes)) return published;
  if (!Object.hasOwn(changes, key)) return published;
  const value = (changes as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

/** Revizyon `links` önerirse o liste, önermezse kayıtlı bağlantılar; okunamazsa `null`. */
async function revision_links(
  supabase: ServerClient,
  product_id: string,
  changes: unknown,
): Promise<CandidateLink[] | null> {
  const has_links =
    changes !== null &&
    typeof changes === "object" &&
    !Array.isArray(changes) &&
    Object.hasOwn(changes, "links");
  if (!has_links) return read_links(supabase, product_id);
  const proposed = parseRevisionLinks((changes as Record<string, unknown>).links);
  if (!proposed) {
    console.error("[review] decision · product_revisions: geçersiz bağlantı önerisi", product_id);
    return null;
  }
  return proposed.map(({ link_type, url }) => ({ link_type, url }));
}

/** Kategorinin birimi; sözlük okunamazsa `undefined` (karar verilmez). */
async function read_unit(category: string | null): Promise<string | null | undefined> {
  const categories = await listUnitCategories();
  if (!categories.ok) return undefined;
  return categories.data.find((c) => c.code === category)?.unit ?? null;
}

/** İlk yayın adayı: ürünün durumu, sürüm metni ve kayıtlı bağlantıları (adresler DB'den). */
export async function get_publish_candidate(product_id: string): Promise<Result<PublishCandidate>> {
  const supabase = await createClient();
  const { data: product, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select("status, updated_at, name, slug, category, video_url")
    .eq("id", product_id)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error) {
    console.error("[review] decision · products:", error.message);
    return fail(READ_FAILED);
  }
  if (!product) return ok({ kind: "not_found" });

  const [links, unit] = await Promise.all([
    read_links(supabase, product_id),
    read_unit(product.category),
  ]);
  if (!links || unit === undefined) return fail(READ_FAILED);
  return ok({
    kind: "found",
    status: product.status,
    updated_at: product.updated_at,
    name: product.name ?? null,
    slug: product.slug ?? null,
    links,
    video: { unit, video_url: product.video_url },
  });
}

/**
 * Revizyon onayı adayı: revizyon, yayındaki ürünün sürümü ve onaydan sonra geçerli olacak
 * bağlantılar. Revizyon bağlantıları değiştiriyorsa (`changes.links`, T-009) önerilen liste,
 * değiştirmiyorsa ürünün kayıtlı bağlantıları (sözleşme · Yayın onayı bağlantı kanıtı: kanıt
 * "revizyonun önerdiği son bağlantı"yla alınır). Önerilen liste okunamazsa onay yapılmaz.
 */
export async function get_revision_candidate(
  revision_id: string,
): Promise<Result<RevisionCandidate>> {
  const supabase = await createClient();
  const marketplace = supabase.schema("marketplace");
  const { data: revision, error } = await marketplace
    .from("product_revisions")
    .select("product_id, status, updated_at, changes")
    .eq("id", revision_id)
    .maybeSingle();
  if (error) {
    console.error("[review] decision · product_revisions:", error.message);
    return fail(READ_FAILED);
  }
  if (!revision) return ok({ kind: "not_found" });

  const { data: product, error: product_error } = await marketplace
    .from("products")
    .select("status, updated_at, name, slug, category, video_url")
    .eq("id", revision.product_id)
    .eq("is_deleted", false)
    .maybeSingle();
  if (product_error) {
    console.error("[review] decision · products:", product_error.message);
    return fail(READ_FAILED);
  }
  if (!product) return ok({ kind: "not_found" });

  const category = revision_value(revision.changes, "category", product.category);
  const video_url = revision_value(revision.changes, "video_url", product.video_url);
  const [links, unit] = await Promise.all([
    revision_links(supabase, revision.product_id, revision.changes),
    read_unit(category),
  ]);
  if (!links || unit === undefined) return fail(READ_FAILED);
  return ok({
    kind: "found",
    product_id: revision.product_id,
    revision_status: revision.status,
    revision_updated_at: revision.updated_at,
    product_status: product.status,
    product_updated_at: product.updated_at,
    product_name: product.name ?? null,
    product_slug: product.slug ?? null,
    links,
    video: { unit, video_url },
  });
}

export type ProductNotificationMeta = { name: string | null; slug: string | null };

/** Bildirim metni için ürün adı ve slug bilgisini okur; hata olursa `null` döner. */
export async function get_product_notification_meta(
  product_id: string,
): Promise<ProductNotificationMeta | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .from("products")
    .select("name, slug")
    .eq("id", product_id)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error) {
    console.error("[review] decision · notification_meta:", error.message);
    return null;
  }
  return data ? { name: data.name ?? null, slug: data.slug ?? null } : null;
}

export type LastRejection = { actor_id: string; created_at: string };

/**
 * Son ret bilgisi: karar veren ve zaman `activity_log`'dan okunur (T-021; ürün ve revizyon
 * tablolarında karar veren kolonu yok). Revizyon verilirse o revizyonun reddi, verilmezse
 * başvurunun (`rejected`) son reddi.
 */
export async function get_last_rejection(
  product_id: string,
  revision_id?: string,
): Promise<Result<LastRejection | null>> {
  await requireProgramTeam();
  const supabase = await createClient();
  let query = supabase
    .schema("marketplace")
    .from("activity_log")
    .select("actor_id, created_at")
    .eq("product_id", product_id);
  query = revision_id
    ? query.eq("revision_id", revision_id).eq("action", "revision_rejected")
    : query.eq("action", "rejected");
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[review] decision · activity_log:", error.message);
    return fail("Ret bilgisi şu an okunamadı.");
  }
  return ok(data);
}
