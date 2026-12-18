import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getReviewPreview } from "./queries";
import { NOTICE_REVISION_WITHDRAWN } from "./review-state";

vi.mock("server-only", () => ({}));

// requireProgramTeam'in gövdesi #57'de; burada taklit edilir (AC-2.2.1-02).
const requireProgramTeam = vi.fn();
const isProductMember = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
  isProductMember: (id: string) => isProductMember(id),
}));

type TableResult = { data: unknown; error: { message: string } | null };
type Step = "select" | "eq" | "lte" | "order" | "limit" | "in";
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
  for (const step of ["select", "eq", "lte", "order", "limit", "in"] as const) {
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
  sprint_id: null,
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
  // Yalnızca proje rolü okunur; biri seçilmemiş.
  product_members: [{ project_role: "dev" }, { project_role: null }],
};

type Preview = Awaited<ReturnType<typeof found>>;
/** Tamam olmayan maddeler: [id, durum, mesaj]. */
const problems = (preview: Preview) =>
  preview.checklist
    .filter((item) => item.state !== "done")
    .map((item) => [item.id, item.state, item.message]);

function seed(overrides: Record<string, TableResult> = {}) {
  results = {
    "marketplace.products": { data: productRow, error: null },
    "marketplace.product_platforms": { data: [{ platform_code: "web" }], error: null },
    "marketplace.platforms": {
      data: [
        { code: "web", label: "Web" },
        { code: "mobile", label: "Mobil" },
      ],
      error: null,
    },
    "marketplace.partners": { data: { name: "Örnek Partner" }, error: null },
    "marketplace.sources": { data: { label: "Program" }, error: null },
    // Sözlük sırası (position); ürünün kodları farklı sırada, "vue" üründe yok.
    "marketplace.technologies": {
      data: [
        { code: "postgres", label: "PostgreSQL" },
        { code: "vue", label: "Vue" },
        { code: "react", label: "React" },
      ],
      error: null,
    },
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
  isProductMember.mockResolvedValue(false);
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
    // Ekipten yalnızca proje rolü: ad, Ürün Sahibi ve ortak.users okunmaz (görünürlük kararı açık).
    expect(columns).toContain("product_members(project_role)");
    expect(columns).not.toMatch(/is_owner|user_id/);
    expect(products.eq).toHaveBeenCalledWith("id", PRODUCT_ID);
    expect(products.eq).toHaveBeenCalledWith("is_deleted", false);
    expect(builders["marketplace.public_products"]).toBeUndefined();
  });

  it("bekleyen revizyonun önerilen görsellerini imzalar ve kontrol listesinde kullanır", async () => {
    const proposed = `${PRODUCT_ID}/00000000-0000-4000-8000-000000000002.webp`;
    seed({
      "marketplace.products": { data: { ...productRow, status: "published" }, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "revision",
          status: "pending",
          submitted_at: null,
          changes: { images: [{ storage_key: proposed, kind: "cover", position: 0 }] },
        },
        error: null,
      },
    });

    const preview = await found();

    expect(preview.changed_fields).toContain("images");
    expect(signStorageKeys).toHaveBeenCalledWith(expect.anything(), [proposed]);
    expect(preview.images).toEqual([
      { id: proposed, kind: "cover", position: 0, url: `https://signed.example/${proposed}` },
    ]);
    expect(preview.checklist).toContainEqual(
      expect.objectContaining({ id: "gallery", state: "missing" }),
    );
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
      platform_labels: ["Web"],
      partner_name: null,
      source_label: "Program",
      sprint_name: null,
      technology_labels: ["PostgreSQL", "React"],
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

  it("kontrol listesi ortak değerlendirmeyle kurulur; nötr mesaj, düzenleme hedefi yok", async () => {
    const preview = await found();
    expect(preview.checklist.map((item) => item.id)).toEqual([
      "name",
      "summary",
      "description",
      "category",
      "platforms",
      "source",
      "slug",
      "links",
      "cover",
      "gallery",
      "members",
    ]);
    expect(problems(preview)).toEqual([
      ["summary", "invalid", "Özet en az 20 karakter olmalı."],
      ["description", "invalid", "Açıklama en az 300 karakter olmalı."],
      ["members", "missing", "1 üyenin proje rolü seçilmemiş."],
    ]);
    expect(JSON.stringify(preview.checklist)).not.toMatch(/target|\/products\/|focus=team/);
  });

  it("kapak ve galeri eksikse kontrol listesi gösterir", async () => {
    seed({
      "marketplace.products": {
        data: {
          ...productRow,
          product_images: [{ id: "g", kind: "gallery", position: 1, storage_key: "k" }],
        },
        error: null,
      },
    });
    expect(problems(await found()).filter(([id]) => id === "cover" || id === "gallery")).toEqual([
      ["cover", "missing", "Kapak görseli yok."],
      ["gallery", "missing", "Galeride 1 görsel var, en az 2 gerekli."],
    ]);
  });

  it("ekip satırı dönmezse (RLS) ekip maddesi 'okunamadı', 'üye yok' değil", async () => {
    seed({ "marketplace.products": { data: { ...productRow, product_members: [] }, error: null } });
    const members = (await found()).checklist.find((item) => item.id === "members");
    expect(members).toEqual({
      id: "members",
      label: "Ürün ekibi ve proje rolleri",
      state: "pending",
      message: "Ürün ekibi okunamadı.",
    });
  });

  it("kontrol edilmemiş bağlantıda bağlantı maddesi bekler", async () => {
    seed({
      "marketplace.products": {
        data: {
          ...productRow,
          product_links: [
            {
              link_type: "app_store",
              title: "a",
              url: "https://a",
              check_status: null,
              checked_at: null,
            },
          ],
        },
        error: null,
      },
    });
    expect(problems(await found())).toContainEqual([
      "links",
      "pending",
      "Bağlantı kontrolü henüz sonuçlanmadı.",
    ]);
  });

  it("alan kuralları: eksik sayfa adresi", async () => {
    seed({
      "marketplace.products": {
        data: {
          ...productRow,
          summary: "Yirmi karakterden uzun bir özet",
          description: "a".repeat(300),
          slug: null,
          product_members: [{ project_role: "dev" }],
        },
        error: null,
      },
    });
    expect(problems(await found())).toEqual([["slug", "missing", "Sayfa adresi zorunludur."]]);
  });

  it("platform etiketleri sözlük sırasıyla okunur; partner yoksa partner okunmaz", async () => {
    const preview = await found();
    expect(builders["marketplace.platforms"].order).toHaveBeenCalledWith("position");
    expect(builders["marketplace.partners"]).toBeUndefined();
    expect(preview.content.platform_labels).toEqual(["Web"]);
    expect(preview.content.partner_name).toBeNull();
    expect(preview.has_partner).toBe(false);
  });

  it("platform ya da partner okunamazsa önizleme açılır, etiket boş kalır", async () => {
    seed({
      "marketplace.products": {
        data: { ...productRow, partner_id: "00000000-0000-4000-8000-0000000000c1" },
        error: null,
      },
      "marketplace.platforms": { data: null, error: { message: "rls" } },
      "marketplace.partners": { data: null, error: { message: "rls" } },
    });
    const preview = await found();
    expect(preview.content.platform_labels).toEqual([]);
    expect(preview.content.partner_name).toBeNull();
    // Partner adı okunamasa da onay kutusu kimliğe göre zorunlu kalır (T-020).
    expect(preview.has_partner).toBe(true);
  });

  it("kaynak etiketi ve teknoloji adları sözlükten, sözlük sırasıyla okunur (AC-2.2.1-03)", async () => {
    const preview = await found();
    expect(builders["marketplace.sources"].eq).toHaveBeenCalledWith("code", "program");
    expect(builders["marketplace.technologies"].order).toHaveBeenCalledWith("position");
    expect(preview.content.source_label).toBe("Program");
    // Sözlükte olmayan kod atlanır.
    expect(preview.content.technology_labels).toEqual(["PostgreSQL", "React"]);
  });

  it("kaynak ya da teknoloji yoksa sözlükler okunmaz", async () => {
    seed({
      "marketplace.products": {
        data: { ...productRow, source: null, product_technologies: [] },
        error: null,
      },
    });
    const preview = await found();
    expect(builders["marketplace.sources"]).toBeUndefined();
    expect(builders["marketplace.technologies"]).toBeUndefined();
    expect(preview.content.source_label).toBeNull();
    expect(preview.content.technology_labels).toEqual([]);
  });

  it("kaynak ya da teknoloji sözlüğü okunamazsa önizleme açılır, etiketler boş kalır", async () => {
    seed({
      "marketplace.sources": { data: null, error: { message: "rls" } },
      "marketplace.technologies": { data: null, error: { message: "rls" } },
    });
    const preview = await found();
    expect(preview.content.source_label).toBeNull();
    expect(preview.content.technology_labels).toEqual([]);
    expect(console.error).toHaveBeenCalledWith("[review] getReviewPreview sources:", "rls");
    expect(console.error).toHaveBeenCalledWith("[review] getReviewPreview technologies:", "rls");
  });

  it("kaynak sprint_case ise sprint etiketi shared/sprints (withSprintLabels) ile okunur (AC-2.2.1-03)", async () => {
    seed({
      "marketplace.products": {
        data: { ...productRow, source: "sprint_case", sprint_id: 2 },
        error: null,
      },
      "ortak.sprints": {
        data: [
          {
            id: 2,
            name: "Sprint 1",
            starts_on: "2026-11-01",
            ends_on: "2026-11-14",
            iterations: { name: "İterasyon 2" },
          },
          {
            id: 1,
            name: "Sprint 1",
            starts_on: "2026-09-01",
            ends_on: "2026-09-14",
            iterations: { name: "İterasyon 1" },
          },
        ],
        error: null,
      },
    });
    const preview = await found();
    expect(schema).toHaveBeenCalledWith("ortak");
    expect(preview.content.sprint_name).toBe("Sprint 1 · İterasyon 2");
  });

  it("kaynak sprint_case değilse sprint_id olsa da ortak.sprints okunmaz ve sprint_name null olur", async () => {
    seed({
      "marketplace.products": {
        data: { ...productRow, source: "partner_project", sprint_id: 4 },
        error: null,
      },
    });
    const preview = await found();
    expect(builders["ortak.sprints"]).toBeUndefined();
    expect(preview.content.sprint_name).toBeNull();
  });

  it("ortak.sprints okunamazsa önizleme açılır, sprint_name null kalır", async () => {
    seed({
      "marketplace.products": {
        data: { ...productRow, source: "sprint_case", sprint_id: 4 },
        error: null,
      },
      "ortak.sprints": { data: null, error: { message: "rls" } },
    });
    const preview = await found();
    expect(preview.content.sprint_name).toBeNull();
    expect(console.error).toHaveBeenCalledWith("[sprints] listStartedSprints:", "rls");
  });

  it("sözlük okunamazsa önizleme açılır ve bağlantı etiketi boş kalır", async () => {
    seed({ "marketplace.link_types": { data: null, error: { message: "rls" } } });
    const preview = await found();
    // Sözlük sırası yoksa kanonik tür sırası (LINK_TYPES) kalır.
    expect(preview.links.map((link) => [link.link_type, link.label])).toEqual([
      ["live_demo", undefined],
      ["source_code", undefined],
    ]);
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
          updated_at: "2026-12-06T08:00:00.123456+00:00",
          changes: {
            summary: "Yeni özet",
            technologies: ["postgres", "react"], // yalnızca sıra farkı: değişiklik değil
            name: "  Örnek Ürün ", // yalnızca boşluk farkı: değişiklik değil
            video: "x", // küme dışı anahtar: atlanır
          },
        },
        error: null,
      },
    });
    const preview = await found();

    const revisions = builders["marketplace.product_revisions"];
    expect(revisions.select).toHaveBeenCalledWith("id, status, submitted_at, updated_at, changes");
    expect(revisions.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(revisions.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(preview.state).toEqual({ kind: "revision", actionable: true, notice: null });
    // Sürüm metni DB'den geldiği gibi taşınır (onay/ret beklenen sürümü, Date'e çevrilmez).
    expect(preview.revision).toEqual({
      id: "rev-1",
      status: "pending",
      submitted_at: "2026-12-06T08:00:00Z",
      updated_at: "2026-12-06T08:00:00.123456+00:00",
    });
    expect(preview.has_partner).toBe(false);
    expect(preview.content.summary).toBe("Yeni özet");
    expect(preview.content.description).toBe("Uzun açıklama");
    expect(preview.changed_fields).toEqual(["summary"]);
    expect(preview.product.name).toBe("Örnek Ürün");
    // Zorunlu alanlar yayına çıkacak (düzenlenmiş) değerlerle denetlenir.
    expect(problems(preview)).toContainEqual([
      "summary",
      "invalid",
      "Özet en az 20 karakter olmalı.",
    ]);
  });

  it("bekleyen revizyon bağlantı öneriyorsa önerilen liste gösterilir ve vurgulanır (T-009)", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-2",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          updated_at: "2026-12-06T08:00:00Z",
          changes: {
            links: [
              { link_type: "live_demo", title: "Canlı demo", url: "https://ornek.com" },
              { link_type: "app_store", title: "App Store", url: "https://apps.apple.com/app/id1" },
            ],
          },
        },
        error: null,
      },
    });
    const preview = await found();
    expect(preview.changed_fields).toEqual(["links"]);
    // Aynı adresli demo yayındaki kontrol sonucunu taşır; yeni mağaza bağlantısı kontrol edilmedi.
    // Kaldırılan kaynak kod bağlantısı listede yok.
    expect(preview.links.map((link) => [link.link_type, link.check_status])).toEqual([
      ["live_demo", "ok"],
      ["app_store", null],
    ]);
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
    const checked = problems(await found());
    expect(checked).toContainEqual(["summary", "missing", "Özet zorunludur."]);
    expect(checked.map(([id]) => id)).not.toContain("description");
  });

  it("bekleyen revizyonda platform ve partner adları yayına çıkacak değerlerle okunur", async () => {
    const PARTNER_ID = "00000000-0000-4000-8000-0000000000b1";
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          changes: { platforms: ["mobile"], partner_id: PARTNER_ID },
        },
        error: null,
      },
      "marketplace.platforms": {
        data: [
          { code: "web", label: "Web" },
          { code: "mobile", label: "Mobil" },
        ],
        error: null,
      },
    });
    const preview = await found();
    expect(builders["marketplace.platforms"].order).toHaveBeenCalledWith("position");
    expect(builders["marketplace.partners"].eq).toHaveBeenCalledWith("id", PARTNER_ID);
    expect(preview.content).toMatchObject({
      platform_labels: ["Mobil"],
      partner_name: "Örnek Partner",
    });
    expect(preview.changed_fields).toEqual(["platforms", "partner_id"]);
    // Yayına çıkacak değerde partner var: onayda partner onay kutusu zorunlu.
    expect(preview.has_partner).toBe(true);
  });

  it("bekleyen revizyonda kaynak ve teknolojiler yayına çıkacak değerlerle okunur", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          changes: { source: "partner_project", technologies: ["vue"] },
        },
        error: null,
      },
      "marketplace.sources": { data: { label: "Partner projesi" }, error: null },
    });
    const preview = await found();
    expect(builders["marketplace.sources"].eq).toHaveBeenCalledWith("code", "partner_project");
    expect(preview.content).toMatchObject({
      source_label: "Partner projesi",
      technology_labels: ["Vue"],
    });
    expect(preview.changed_fields).toEqual(["source", "technologies"]);
  });

  it("bekleyen revizyonda sprint_id değiştiyse yeni sprint adı okunur ve sprint_id vurgulanır", async () => {
    seed({
      "marketplace.products": {
        data: { ...publishedRow, source: "sprint_case", sprint_id: 3 },
        error: null,
      },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          changes: { sprint_id: 4 },
        },
        error: null,
      },
      "ortak.sprints": {
        data: [
          {
            id: 4,
            name: "Sprint 4",
            starts_on: "2026-12-01",
            ends_on: "2026-12-14",
            iterations: { name: "İterasyon 1" },
          },
          {
            id: 3,
            name: "Sprint 3",
            starts_on: "2026-11-15",
            ends_on: "2026-11-30",
            iterations: { name: "İterasyon 1" },
          },
        ],
        error: null,
      },
    });
    const preview = await found();
    expect(preview.content.sprint_name).toBe("Sprint 4");
    expect(preview.changed_fields).toEqual(["sprint_id"]);
  });

  it("revizyon okunamazsa hata mesajı döner", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": { data: null, error: { message: "rls" } },
    });
    await expect(getReviewPreview(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });

  it("kendi ekibinin ürünü (PO 10 Ara): bekleyen revizyon pasif, PO metni", async () => {
    isProductMember.mockResolvedValue(true);
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          updated_at: "2026-12-06T08:00:00.123456+00:00",
          changes: {},
        },
        error: null,
      },
    });
    const preview = await found();
    expect(isProductMember).toHaveBeenCalledWith(PRODUCT_ID);
    expect(preview.state).toEqual({
      kind: "revision",
      actionable: false,
      notice: "Kendi ekibinizin ürünü için karar veremezsiniz",
      own_team: true,
    });
  });

  it("üyelik sorgusu hatası yetki reddi gibi gösterilmez: önizleme hatası döner", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    isProductMember.mockRejectedValue(new Error("Üyelik kontrolü yapılamadı: x"));
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status: "pending",
          submitted_at: "2026-12-06T08:00:00Z",
          updated_at: "2026-12-06T08:00:00.123456+00:00",
          changes: {},
        },
        error: null,
      },
    });
    await expect(getReviewPreview(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });
});

describe("getReviewPreview · revizyon görselleri (AC-1.2.1-07, AC-2.2.1-04)", () => {
  // Revizyon listesi `<product_id>/<uuid>.<uzantı>` anahtarı ister; canlı satırlar da bu biçimde.
  const key = (n: number) =>
    `${PRODUCT_ID}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}.webp`;
  const liveImages = [
    { id: "img-c", kind: "cover", position: 0, storage_key: key(1) },
    { id: "img-g1", kind: "gallery", position: 1, storage_key: key(2) },
    { id: "img-g2", kind: "gallery", position: 2, storage_key: key(3) },
  ];
  const signed = (k: string) => `https://signed.example/${k}`;

  function seedRevision(
    changes: Record<string, unknown>,
    {
      status = "pending",
      product_images = liveImages,
    }: { status?: string; product_images?: unknown[] } = {},
  ) {
    seed({
      "marketplace.products": {
        data: { ...productRow, status: "published", product_images },
        error: null,
      },
      "marketplace.product_revisions": {
        data: {
          id: "rev-1",
          status,
          submitted_at: "2026-12-06T08:00:00Z",
          updated_at: "2026-12-06T08:00:00.123456+00:00",
          changes,
        },
        error: null,
      },
    });
  }

  const imageProblems = (preview: Preview) =>
    problems(preview).filter(([id]) => id === "cover" || id === "gallery");

  it("images anahtarı yoksa yayındaki görseller imzalanır; kimlik satırınki, vurgu yok", async () => {
    seedRevision({ summary: "Yeni ve yeterince uzun bir özet metni" });
    const preview = await found();

    expect(signStorageKeys).toHaveBeenCalledWith(expect.anything(), [key(1), key(2), key(3)]);
    expect(preview.images).toEqual([
      { id: "img-c", kind: "cover", position: 0, url: signed(key(1)) },
      { id: "img-g1", kind: "gallery", position: 1, url: signed(key(2)) },
      { id: "img-g2", kind: "gallery", position: 2, url: signed(key(3)) },
    ]);
    expect(preview.changed_fields).toEqual(["summary"]);
    expect(imageProblems(preview)).toEqual([]);
  });

  it("geçersiz images atlanır ve loglanır; yayındaki görseller gösterilir", async () => {
    const otherProduct =
      "00000000-0000-4000-8000-0000000000ff/00000000-0000-4000-8000-000000000009.webp";
    const invalidLists = [
      [{ storage_key: otherProduct, kind: "cover", position: 0 }], // başka ürünün klasörü
      [
        { storage_key: key(1), kind: "cover", position: 0 },
        { storage_key: key(9), kind: "cover", position: 0 }, // iki kapak
      ],
    ];
    for (const images of invalidLists) {
      vi.mocked(console.error).mockClear();
      signStorageKeys.mockClear();
      seedRevision({ images });
      const preview = await found();

      expect(console.error).toHaveBeenCalledWith(
        "[review] getReviewPreview: atlanan revizyon anahtarları",
        ["images"],
      );
      expect(signStorageKeys).toHaveBeenCalledWith(expect.anything(), [key(1), key(2), key(3)]);
      expect(preview.images.map((image) => image.id)).toEqual(["img-c", "img-g1", "img-g2"]);
      expect(preview.changed_fields).toEqual([]);
    }
  });

  it("korunan ve yeni dosyalar: hepsi imzalanır, kapak önce ve galeri sırasıyla", async () => {
    // jsonb sırası karışık: önizleme kapak önce, galeri position sırasıyla gösterir.
    seedRevision({
      images: [
        { storage_key: key(8), kind: "gallery", position: 3 }, // yeni
        { storage_key: key(2), kind: "gallery", position: 2 }, // korunan, sırası değişti
        { storage_key: key(9), kind: "cover", position: 0 }, // yeni kapak
        { storage_key: key(3), kind: "gallery", position: 1 }, // korunan, sırası değişti
      ],
    });
    const preview = await found();

    expect(preview.changed_fields).toEqual(["images"]);
    expect(signStorageKeys).toHaveBeenCalledWith(expect.anything(), [
      key(9),
      key(3),
      key(2),
      key(8),
    ]);
    // Korunan görsel canlı satırın kimliğini, yeni görsel storage_key'ini taşır. Kaldırılan eski
    // kapak (key 1) imzalanmaz ve gösterilmez.
    expect(preview.images).toEqual([
      { id: key(9), kind: "cover", position: 0, url: signed(key(9)) },
      { id: "img-g2", kind: "gallery", position: 1, url: signed(key(3)) },
      { id: "img-g1", kind: "gallery", position: 2, url: signed(key(2)) },
      { id: key(8), kind: "gallery", position: 3, url: signed(key(8)) },
    ]);
  });

  it("kontrol listesi önerilen tam listeye göre: yayındaki eksik olsa da kapak ve galeri tamam", async () => {
    seedRevision(
      {
        images: [
          { storage_key: key(1), kind: "cover", position: 0 },
          { storage_key: key(2), kind: "gallery", position: 1 },
          { storage_key: key(3), kind: "gallery", position: 2 },
        ],
      },
      { product_images: [liveImages[0]] },
    );
    const preview = await found();

    expect(preview.changed_fields).toEqual(["images"]);
    expect(imageProblems(preview)).toEqual([]);
  });

  it("kontrol listesi önerilen listedeki eksikleri gösterir: kapak yok, galeride 1 görsel", async () => {
    seedRevision({ images: [{ storage_key: key(2), kind: "gallery", position: 1 }] });
    const preview = await found();

    expect(imageProblems(preview)).toEqual([
      ["cover", "missing", "Kapak görseli yok."],
      ["gallery", "missing", "Galeride 1 görsel var, en az 2 gerekli."],
    ]);
  });

  it("yalnızca sıra numarası boşluğu farkı değişiklik sayılmaz", async () => {
    seedRevision({
      images: [
        { storage_key: key(1), kind: "cover", position: 0 },
        { storage_key: key(2), kind: "gallery", position: 1 },
        { storage_key: key(3), kind: "gallery", position: 5 },
      ],
    });
    const preview = await found();

    expect(preview.changed_fields).toEqual([]);
    expect(preview.images.map((image) => image.id)).toEqual(["img-c", "img-g1", "img-g2"]);
  });

  // Kapanmış revizyon: reject_product_revision `rejected` yapar (T-020 sözleşmesi); geri çekilen ya
  // da arşivde taslağa dönen revizyon `draft` olur. İkisinde de önerilen görseller uygulanmaz.
  it.each([
    ["rejected", "geri çevrilmiş"],
    ["draft", "geri çekilmiş"],
  ])("%s (%s) revizyonun görselleri uygulanmaz", async (status) => {
    seedRevision({ images: [{ storage_key: key(9), kind: "cover", position: 0 }] }, { status });
    const preview = await found();

    expect(signStorageKeys).toHaveBeenCalledWith(expect.anything(), [key(1), key(2), key(3)]);
    expect(preview.images.map((image) => image.id)).toEqual(["img-c", "img-g1", "img-g2"]);
    expect(preview.changed_fields).toEqual([]);
  });

  it("imzalanamayan önerilen görsel url: null kalır", async () => {
    signStorageKeys.mockImplementation(async (_client: unknown, keys: string[]) => {
      return new Map(keys.map((k) => [k, k === key(8) ? null : signed(k)]));
    });
    seedRevision({
      images: [
        { storage_key: key(1), kind: "cover", position: 0 },
        { storage_key: key(2), kind: "gallery", position: 1 },
        { storage_key: key(8), kind: "gallery", position: 2 },
      ],
    });
    const preview = await found();

    expect(preview.images).toContainEqual({ id: key(8), kind: "gallery", position: 2, url: null });
  });
});
