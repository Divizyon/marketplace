import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getReviewPreview } from "./queries";
import { NOTICE_REVISION_WITHDRAWN } from "./review-state";

vi.mock("server-only", () => ({}));

// requireProgramTeam'in gövdesi #57'de; burada taklit edilir (AC-2.2.1-02).
const requireProgramTeam = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: () => requireProgramTeam() }));

type TableResult = { data: unknown; error: { message: string } | null };
type Step = "select" | "eq" | "order" | "limit" | "in";
type Builder = Record<Step, ReturnType<typeof vi.fn>> & {
  maybeSingle: ReturnType<typeof vi.fn>;
  then: PromiseLike<TableResult>["then"];
};

// Tablo başına sonuç; zincirin her adımı kendini döner, `maybeSingle` ya da `await` ile çözülür.
let results: Record<string, TableResult> = {};
let builders: Record<string, Builder> = {};

function builder(key: string): Builder {
  const result = () => results[key] ?? { data: [], error: null };
  const b = {} as Builder;
  for (const step of ["select", "eq", "order", "limit", "in"] as const) {
    b[step] = vi.fn(() => b);
  }
  b.maybeSingle = vi.fn(async () => result());
  b.then = (onFulfilled, onRejected) => Promise.resolve(result()).then(onFulfilled, onRejected);
  builders[key] = b;
  return b;
}

// İmzalama ortak yardımcıda (#75); burada taklit edilir, sırası ve anahtarları denetlenir.
const signStorageKeys = vi.fn();
vi.mock("@/shared/product-images/signed-urls", () => ({
  signStorageKeys: (...args: unknown[]) => signStorageKeys(...args),
}));
const UNSIGNABLE_KEY = "products/p1/gallery-2.webp";

const schema = vi.fn((name: string) => ({ from: (table: string) => builder(`${name}.${table}`) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

// Sentetik veri (repo public).
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

const productRow = {
  id: PRODUCT_ID,
  slug: "ornek-urun",
  name: "Örnek Ürün",
  summary: "Kısa özet",
  description: "Uzun açıklama",
  category: "web",
  platform: "web",
  source: "program",
  partner_id: null,
  support_email: "destek@ornek.com",
  status: "pending_review",
  maturity: "beta",
  updated_at: "2026-12-05T10:00:00Z",
  video_url: "https://www.youtube.com/watch?v=abcdefghijk",
  product_links: [
    {
      link_type: "source_code",
      title: "Kaynak kod",
      url: "https://ornek.com/kod",
      check_status: null,
      checked_at: null,
    },
    {
      link_type: "live_demo",
      title: "Canlı demo",
      url: "https://ornek.com",
      check_status: "ok",
      checked_at: "2026-12-05T09:00:00Z",
    },
  ],
  // Kapak position'ı galeriden büyük: sıralama yine kapak önce olmalı (ürün düzenleme sayfası gibi).
  product_images: [
    { id: "img-g2", kind: "gallery", position: 2, storage_key: UNSIGNABLE_KEY },
    { id: "img-c", kind: "cover", position: 3, storage_key: "products/p1/cover.webp" },
    { id: "img-g1", kind: "gallery", position: 1, storage_key: "products/p1/gallery-1.webp" },
  ],
  product_technologies: [{ technology_code: "react" }, { technology_code: "postgres" }],
};

function seed(overrides: Record<string, TableResult> = {}) {
  results = {
    "marketplace.products": { data: productRow, error: null },
    "marketplace.link_types": {
      data: [
        { code: "live_demo", label: "Canlı demo", position: 1 },
        { code: "source_code", label: "Kaynak kod", position: 4 },
      ],
      error: null,
    },
    ...overrides,
  };
}

async function found(id = PRODUCT_ID) {
  const result = await getReviewPreview(id);
  if (!result.ok || result.data.kind !== "found") throw new Error("beklenmeyen sonuç");
  return result.data.preview;
}

beforeEach(() => {
  vi.clearAllMocks();
  builders = {};
  requireProgramTeam.mockResolvedValue(undefined);
  signStorageKeys.mockImplementation(async (_client: unknown, keys: string[]) => {
    return new Map(
      keys.map((key) => [key, key === UNSIGNABLE_KEY ? null : `https://signed.example/${key}`]),
    );
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  seed();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getReviewPreview · yetki (AC-2.2.1-02)", () => {
  it("Program Ekibi değilse hiçbir okuma yapmadan durur", async () => {
    requireProgramTeam.mockRejectedValue(new Error("Yetkisiz"));
    await expect(getReviewPreview(PRODUCT_ID)).rejects.toThrow("Yetkisiz");
    expect(schema).not.toHaveBeenCalled();
    expect(signStorageKeys).not.toHaveBeenCalled();
  });

  it("geçersiz kimlikte veritabanına gitmeden not_found döner", async () => {
    await expect(getReviewPreview("abc")).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });
    expect(requireProgramTeam).toHaveBeenCalledOnce();
    expect(schema).not.toHaveBeenCalled();
  });
});

describe("getReviewPreview · okuma", () => {
  it("ana tabloyu belirli kolonlarla, silinmemiş ürün için okur (vitrin görünümü değil)", async () => {
    await getReviewPreview(PRODUCT_ID);
    const products = builders["marketplace.products"];
    const columns = products.select.mock.calls[0][0] as string;
    expect(columns).not.toContain("*");
    expect(columns).toContain("product_links(link_type, title, url, check_status, checked_at)");
    expect(columns).toContain("product_images(id, kind, position, storage_key)");
    expect(columns).toContain("product_technologies(technology_code)");
    // Ekip okunmaz: görünürlük kararı açık (A1).
    expect(columns).not.toContain("product_members");
    expect(products.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
    expect(products.eq).toHaveBeenCalledWith("is_deleted", false);
    expect(builders["marketplace.public_products"]).toBeUndefined();
  });

  it("bulunamayan ürün not_found", async () => {
    seed({ "marketplace.products": { data: null, error: null } });
    await expect(getReviewPreview(PRODUCT_ID)).resolves.toEqual({
      ok: true,
      data: { kind: "not_found" },
    });
  });

  it("ürün okunamazsa hata mesajı döner", async () => {
    seed({ "marketplace.products": { data: null, error: { message: "rls" } } });
    await expect(getReviewPreview(PRODUCT_ID)).resolves.toEqual({
      ok: false,
      error: "Önizleme şu an yüklenemiyor.",
    });
  });

  it("ilk yayın başvurusu: revizyon okunmaz; içerik, bağlantı ve görsel döner, vurgu yok", async () => {
    const preview = await found();

    expect(builders["marketplace.product_revisions"]).toBeUndefined();
    expect(preview.state).toEqual({ kind: "submission", actionable: true, notice: null });
    expect(preview.revision).toBeNull();
    expect(preview.product).toMatchObject({
      name: "Örnek Ürün",
      status: "pending_review",
      maturity: "beta",
    });
    expect(preview.content).toEqual({
      name: "Örnek Ürün",
      summary: "Kısa özet",
      description: "Uzun açıklama",
      category: "web",
      support_email: "destek@ornek.com",
      video_url: "https://www.youtube.com/watch?v=abcdefghijk",
    });
    expect(preview.changed_fields).toEqual([]);
    // link_types.position sırası; saklı kontrol sonucu taşınır.
    expect(preview.links.map((l) => [l.link_type, l.label, l.check_status])).toEqual([
      ["live_demo", "Canlı demo", "ok"],
      ["source_code", "Kaynak kod", null],
    ]);
    // Kapak önce, galeri position sırasıyla; imzalanamayan görsel `null`.
    expect(preview.images.map((i) => [i.id, i.url])).toEqual([
      ["img-c", "https://signed.example/products/p1/cover.webp"],
      ["img-g1", "https://signed.example/products/p1/gallery-1.webp"],
      ["img-g2", null],
    ]);
    expect(preview).not.toHaveProperty("members");
    expect(schema).not.toHaveBeenCalledWith("ortak");
    expect(builders["marketplace.project_roles"]).toBeUndefined();
  });

  it("görseller Program Ekibi kontrolünden sonra, kullanıcının oturumuyla imzalanır", async () => {
    await found();
    expect(signStorageKeys).toHaveBeenCalledOnce();
    const [client, keys] = signStorageKeys.mock.calls[0];
    expect(client).toHaveProperty("schema", schema);
    expect(keys).toEqual(["products/p1/cover.webp", "products/p1/gallery-1.webp", UNSIGNABLE_KEY]);
    expect(requireProgramTeam.mock.invocationCallOrder[0]).toBeLessThan(
      signStorageKeys.mock.invocationCallOrder[0],
    );
  });

  it("zorunlu alanlar ortak gönderim kuralıyla denetlenir", async () => {
    expect((await found()).submission_errors).toEqual([
      "Özet en az 20 karakter olmalı.",
      "Açıklama en az 300 karakter olmalı.",
    ]);

    seed({
      "marketplace.products": {
        data: {
          ...productRow,
          summary: "Yirmi karakterden uzun bir özet",
          description: "a".repeat(300),
          slug: null,
        },
        error: null,
      },
    });
    expect((await found()).submission_errors).toEqual(["Sayfa adresi zorunludur."]);
  });

  it("sözlük okunamazsa önizleme açılır; etiket kod olur", async () => {
    seed({ "marketplace.link_types": { data: null, error: { message: "rls" } } });
    const preview = await found();
    expect(preview.links.map((l) => l.label).sort()).toEqual(["live_demo", "source_code"]);
  });
});

describe("getReviewPreview · revizyon (AC-2.2.1-04)", () => {
  const publishedRow = { ...productRow, status: "published" };

  it("bekleyen revizyon: işlem yapılabilir, değişiklikler uygulanır ve vurgulanır", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          changes: {
            summary: "Yeni özet",
            technologies: ["postgres", "react"], // yalnızca sıra farkı: değişiklik değil
            name: "  Örnek Ürün ", // yalnızca boşluk farkı: değişiklik değil
            images: [], // sonraki adım anahtarı: atlanır
          },
        },
        error: null,
      },
    });
    const preview = await found();

    const revisions = builders["marketplace.product_revisions"];
    expect(revisions.select).toHaveBeenCalledWith("id, status, submitted_at, changes");
    expect(revisions.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(revisions.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(preview.state).toEqual({ kind: "revision", actionable: true, notice: null });
    expect(preview.revision).toEqual({
      id: "rev-1",
      status: "pending",
      submitted_at: "2026-12-06T08:00:00Z",
    });
    expect(preview.content.summary).toBe("Yeni özet");
    expect(preview.content.description).toBe("Uzun açıklama");
    expect(preview.changed_fields).toEqual(["summary"]);
    expect(preview.product.name).toBe("Örnek Ürün");
    // Zorunlu alanlar yayına çıkacak (düzenlenmiş) değerlerle denetlenir.
    expect(preview.submission_errors).toContain("Özet en az 20 karakter olmalı.");
  });

  it("geri çekilmiş revizyon: butonlar pasif ve bilgilendirme", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "withdrawn",
          submitted_at: null,
          changes: { summary: "Geri çekilen özet" },
        },
        error: null,
      },
    });
    const preview = await found();
    expect(preview.state).toEqual({
      kind: "revision",
      actionable: false,
      notice: NOTICE_REVISION_WITHDRAWN,
    });
    // Geri çekilen değişiklik uygulanmaz; yayındaki sürüm gösterilir.
    expect(preview.content.summary).toBe("Kısa özet");
    expect(preview.changed_fields).toEqual([]);
  });

  it("bekleyen revizyonda zorunlu alanlar düzenlenmiş değerlerle denetlenir", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          changes: { description: "a".repeat(300), summary: null },
        },
        error: null,
      },
    });
    expect((await found()).submission_errors).toEqual(["Özet zorunludur."]);
  });

  it("revizyon okunamazsa hata mesajı döner", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": { data: null, error: { message: "rls" } },
    });
    await expect(getReviewPreview(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });
});
