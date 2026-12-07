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

const schema = vi.fn((name: string) => ({ from: (table: string) => builder(`${name}.${table}`) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));

// Sentetik veri (repo public).
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const OWNER_ID = "00000000-0000-4000-8000-0000000000a1";
const MEMBER_ID = "00000000-0000-4000-8000-0000000000a2";

const productRow = {
  id: PRODUCT_ID,
  slug: "ornek-urun",
  name: "Örnek Ürün",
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
  product_images: [
    { id: "img-2", kind: "gallery", position: 2 },
    { id: "img-1", kind: "cover", position: 1 },
  ],
  product_members: [
    {
      user_id: MEMBER_ID,
      project_role: "dev",
      is_owner: false,
      created_at: "2026-12-01T00:00:00Z",
    },
    { user_id: OWNER_ID, project_role: null, is_owner: true, created_at: "2026-12-02T00:00:00Z" },
  ],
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
    "marketplace.project_roles": { data: [{ code: "dev", label: "Geliştirici" }], error: null },
    "ortak.users": {
      data: [
        { id: OWNER_ID, name: "Deneme", surname: "Sahip" },
        { id: MEMBER_ID, name: "Deneme", surname: "Üye" },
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
    expect(columns).toContain("product_images(id, kind, position)");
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

  it("ilk yayın başvurusu: revizyon okunmaz; bağlantı, görsel, ekip ve video döner", async () => {
    const preview = await found();

    expect(builders["marketplace.product_revisions"]).toBeUndefined();
    expect(preview.state).toEqual({ kind: "submission", actionable: true, notice: null });
    expect(preview.revision).toBeNull();
    expect(preview.product).toMatchObject({
      name: "Örnek Ürün",
      status: "pending_review",
      maturity: "beta",
      video_url: "https://www.youtube.com/watch?v=abcdefghijk",
    });
    // link_types.position sırası; saklı kontrol sonucu taşınır.
    expect(preview.links.map((l) => [l.link_type, l.label, l.check_status])).toEqual([
      ["live_demo", "Canlı demo", "ok"],
      ["source_code", "Kaynak kod", null],
    ]);
    expect(preview.images.map((i) => [i.id, i.url])).toEqual([
      ["img-1", null],
      ["img-2", null],
    ]);
    expect(preview.members).toEqual([
      { user_id: OWNER_ID, name: "Deneme Sahip", project_role_label: null, is_owner: true },
      {
        user_id: MEMBER_ID,
        name: "Deneme Üye",
        project_role_label: "Geliştirici",
        is_owner: false,
      },
    ]);
    expect(builders["ortak.users"].in).toHaveBeenCalledWith("id", [MEMBER_ID, OWNER_ID]);
  });

  it("ortak.users ya da sözlükler okunamazsa önizleme açılır; ad boş, etiket kod olur", async () => {
    seed({
      "ortak.users": { data: null, error: { message: "rls" } },
      "marketplace.link_types": { data: null, error: { message: "rls" } },
    });
    const preview = await found();
    expect(preview.members.every((m) => m.name === null)).toBe(true);
    expect(preview.links.map((l) => l.label).sort()).toEqual(["live_demo", "source_code"]);
  });
});

describe("getReviewPreview · revizyon (AC-2.2.1-04)", () => {
  const publishedRow = { ...productRow, status: "published" };

  it("bekleyen revizyon: işlem yapılabilir, en son revizyon okunur", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: { id: "rev-1", status: "pending", submitted_at: "2026-12-06T08:00:00Z" },
        error: null,
      },
    });
    const preview = await found();

    const revisions = builders["marketplace.product_revisions"];
    expect(revisions.select).toHaveBeenCalledWith("id, status, submitted_at");
    expect(revisions.eq).toHaveBeenCalledWith("product_id", PRODUCT_ID);
    expect(revisions.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(preview.state).toEqual({ kind: "revision", actionable: true, notice: null });
    expect(preview.revision).toEqual({
      id: "rev-1",
      status: "pending",
      submitted_at: "2026-12-06T08:00:00Z",
    });
  });

  it("geri çekilmiş revizyon: butonlar pasif ve bilgilendirme", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": {
        data: { id: "rev-1", status: "withdrawn", submitted_at: null },
        error: null,
      },
    });
    expect((await found()).state).toEqual({
      kind: "revision",
      actionable: false,
      notice: NOTICE_REVISION_WITHDRAWN,
    });
  });

  it("revizyon okunamazsa hata mesajı döner", async () => {
    seed({
      "marketplace.products": { data: publishedRow, error: null },
      "marketplace.product_revisions": { data: null, error: { message: "rls" } },
    });
    await expect(getReviewPreview(PRODUCT_ID)).resolves.toMatchObject({ ok: false });
  });
});
