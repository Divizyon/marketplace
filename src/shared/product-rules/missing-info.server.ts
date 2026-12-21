import "server-only";
import { cache } from "react";
import { requireProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/shared/result";
import { searchFilter } from "@/shared/ui/list-search";
import { listUnitCategories } from "@/shared/units/server";
import {
  MISSING_INFO_SCOPE,
  OTHER_CATEGORY_LABEL,
  countMissingInfoFlags,
  hasMissingInfo,
  isInMissingInfoScope,
  missingInfoFlags,
  type MissingInfoCounts,
  type MissingInfoFlags,
  type MissingInfoScope,
} from "./missing-info";

/**
 * Eksik bilgi verisi (T-172). /stats kartı, /review/missing-info ve inceleme paneli sayaçları (T-171)
 * bu iki fonksiyonu kullanır. Yetki burada da `lib/auth` ile denetlenir (yalnız Program Ekibi);
 * sorgular kullanıcının oturumuyla yapılır, RLS çalışır.
 */

const PRODUCT_COLUMNS =
  "id, name, slug, status, source, team_id, sprint_id, period_id, maturity, category, description, updated_at" as const;

const LOAD_ERROR = "Eksik bilgiler şu an yüklenemiyor.";

/** Supabase (PostgREST) yanıt başına en fazla 1.000 satır döner; okuma bu boyutta sayfalanır. */
export const PAGE_SIZE = 1000;
/** Sonsuz döngü sigortası: 100.000 satırın üstü hata sayılır. */
const MAX_PAGES = 100;

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/**
 * `.range(from, to)` ile bütün sayfaları sırayla okur. Sayfa `PAGE_SIZE`'tan kısa gelince biter.
 * `page` her çağrıda yeni bir sorgu kurmalıdır (sorgu nesnesi tek kullanımlıktır).
 */
export async function readAllPages<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<{ data: T[]; error: null } | { data: null; error: { message: string } }> {
  const rows: T[] = [];
  for (let index = 0; index < MAX_PAGES; index += 1) {
    const from = index * PAGE_SIZE;
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) return { data: rows, error: null };
  }
  return { data: null, error: { message: `${MAX_PAGES * PAGE_SIZE} satır sınırı aşıldı` } };
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type MissingInfoProduct = {
  id: string;
  name: string | null;
  slug: string | null;
  status: string;
  source: string | null;
  team_id: string | null;
  sprint_id: number | null;
  period_id: string | null;
  maturity: string | null;
  updated_at: string;
  missing: MissingInfoFlags;
};

export type LoadMissingInfoOptions = {
  /** Mevcut sunucu istemcisi; yoksa yeni açılır. */
  supabase?: ServerClient;
  /** Ürün adı ya da slug araması (`shared/ui/list-search` ile doğrulanmış). */
  q?: string;
  /** Test ve olası kapsam değişikliği için; varsayılan `MISSING_INFO_SCOPE`. */
  scope?: MissingInfoScope;
};

/**
 * Kapsamdaki, en az bir eksiği olan ürünler (`updated_at` yeniden eskiye). Kapak, kategori ve açıklama
 * kuralları veritabanında süzülemediği için kapsamdaki bütün ürünler okunur, karar `missingInfoFlags` ile
 * verilir. Ürünler ve kapaklar 1.000'erli sayfalarla okunur (Supabase satır sınırı); sayfa sırası `id` ile
 * sabitlenir. Kategori sözlüğü okunamazsa "Diğer" sessizce 0 görünmesin diye hata döner.
 */
export const loadMissingInfoProducts = cache(async function loadMissingInfoProducts(
  options: LoadMissingInfoOptions = {},
): Promise<Result<MissingInfoProduct[]>> {
  await requireProgramTeam();

  const scope = options.scope ?? MISSING_INFO_SCOPE;
  const supabase = options.supabase ?? (await createClient());
  const db = supabase.schema("marketplace");

  const productsPage = (from: number, to: number) => {
    let products = db.from("products").select(PRODUCT_COLUMNS).eq("is_deleted", false);
    if (scope.statuses !== null) products = products.in("status", [...scope.statuses]);
    if (options.q) {
      products = products.or(searchFilter(options.q, { text: ["name"], ascii: ["slug"] }));
    }
    return products
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to);
  };
  const coversPage = (from: number, to: number) =>
    db
      .from("product_images")
      .select("product_id")
      .eq("kind", "cover")
      .order("id", { ascending: true })
      .range(from, to);

  const [productsRes, coversRes, categories] = await Promise.all([
    readAllPages(productsPage),
    readAllPages(coversPage),
    listUnitCategories(),
  ]);

  if (productsRes.error || coversRes.error || !categories.ok) {
    console.error(
      "[missing-info] loadMissingInfoProducts:",
      (productsRes.error ?? coversRes.error)?.message ?? "kategori listesi okunamadı",
    );
    return fail(LOAD_ERROR);
  }

  const coverIds = new Set(coversRes.data.map((cover) => cover.product_id));
  const otherCodes = new Set(
    categories.data
      .filter((category) => category.label === OTHER_CATEGORY_LABEL)
      .map((category) => category.code),
  );

  return ok(
    productsRes.data.flatMap((product) => {
      if (!isInMissingInfoScope(product.status, scope)) return [];
      const missing = missingInfoFlags(
        { ...product, has_cover: coverIds.has(product.id) },
        otherCodes,
      );
      if (!hasMissingInfo(missing)) return [];
      return [
        {
          id: product.id,
          name: product.name,
          slug: product.slug,
          status: product.status,
          source: product.source,
          team_id: product.team_id,
          sprint_id: product.sprint_id,
          period_id: product.period_id,
          maturity: product.maturity,
          updated_at: product.updated_at,
          missing,
        },
      ];
    }),
  );
});

/** Tür başına ve toplam eksik bilgi sayıları (arama yok). T-171 sekme sayaçları da bunu kullanır. */
export async function countMissingInfo(
  options?: Omit<LoadMissingInfoOptions, "q">,
): Promise<Result<MissingInfoCounts>> {
  const result = await (options ? loadMissingInfoProducts(options) : loadMissingInfoProducts());
  if (!result.ok) return result;
  return ok(countMissingInfoFlags(result.data.map((product) => product.missing)));
}
