import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addSelectionProduct,
  archiveSelection,
  checkSameSelectionTitle,
  closeSelection,
  copySelection,
  createSelection,
  getSelectionQrPng,
  publishSelection,
  removeSelectionProduct,
  reorderSelectionProducts,
  setSelectionProductNote,
  unarchiveSelection,
  updateSelection,
} from "./actions";
import {
  INVALID_FORM_ERROR,
  SELECTION_ARCHIVE_REQUIRES_CLOSE,
  SELECTION_DUPLICATE_TITLE,
  SELECTION_HINT_MESSAGES,
  SELECTION_NO_ACCESS,
  SELECTION_NOT_FOUND,
  SELECTION_QR_UNAVAILABLE,
  SELECTION_SAVE_FAILED,
  SELECTION_STALE_ERROR,
  SELECTION_UNARCHIVE_TITLE_CONFLICT,
} from "./types";
import { finishSelectionUpdate } from "./update-result";

const { get_short_link_for_selection, qr_png } = vi.hoisted(() => ({
  get_short_link_for_selection: vi.fn(),
  qr_png: vi.fn(),
}));

const { isProgramTeam, requireProgramTeam, revalidatePath, redirect, rpc, schema } = vi.hoisted(
  () => {
    const rpc = vi.fn();
    return {
      isProgramTeam: vi.fn(),
      requireProgramTeam: vi.fn(),
      revalidatePath: vi.fn(),
      redirect: vi.fn((path: string) => {
        throw new Error(`NEXT_REDIRECT:${path}`);
      }),
      rpc,
      schema: vi.fn(() => ({ rpc })),
    };
  },
);

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect,
  // Gerçeği gibi: yalnızca Next'in yönlendirme hatasını yeniden fırlatır.
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message.startsWith("NEXT_REDIRECT")) throw error;
  },
}));
vi.mock("@/lib/env", () => ({ env: {}, optionalServerEnv: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ schema }) }));
vi.mock("./short-link", () => ({ get_short_link_for_selection }));
vi.mock("@/shared/qr/qr", () => ({ qr_png, qr_svg: vi.fn(() => "<svg/>") }));
vi.mock("@/lib/auth/permissions", () => ({
  isProgramTeam,
  requireProgramTeam,
  PROGRAM_TEAM_REQUIRED: "Bu sayfa yalnızca Program Ekibine açıktır.",
}));

const SELECTION_ID = "00000000-0000-4000-8000-0000000000aa";

function formData(values: Record<string, string>) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(values)) fd.set(key, value);
  return fd;
}

const VALID = {
  id: SELECTION_ID,
  title: "Demo Günü seçkisi",
  description: "Sentetik açıklama.",
  event_date: "2027-01-15",
};

const NEW_VERSION = "2026-12-12T09:05:00.654321+00:00";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  isProgramTeam.mockResolvedValue(true);
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("createSelection", () => {
  it("Program Ekibi değilse yetki hatası döner, girilenler korunur (AC-4.1.1-01 · TS-F4.1-002)", async () => {
    isProgramTeam.mockResolvedValue(false);
    const result = await createSelection({}, formData(VALID));

    expect(result).toEqual({
      error: "Bu sayfa yalnızca Program Ekibine açıktır.",
      values: { title: VALID.title, description: VALID.description, event_date: VALID.event_date },
    });
  });

  it("geçersiz alanları sunucuda reddeder (AC-4.1.1-04 · TS-F4.1-004)", async () => {
    const result = await createSelection(
      {},
      formData({ ...VALID, title: "ab", description: "x".repeat(301), event_date: "" }),
    );

    expect(result.fieldErrors).toEqual({
      title: "Başlık en az 3 karakter olmalı, şu an 2.",
      description: "Kısa açıklama en fazla 300 karakter olabilir, şu an 301.",
      event_date: "Etkinlik tarihini seç.",
    });
    expect(result.values).toEqual({
      title: "ab",
      description: "x".repeat(301),
      event_date: "",
    });
  });

  it("sınırı aşan başlık ekran atlansa da kabul edilmez (AC-4.1.1-04)", async () => {
    const result = await createSelection({}, formData({ ...VALID, title: "a".repeat(101) }));
    expect(result.fieldErrors?.title).toBe("Başlık en fazla 100 karakter olabilir, şu an 101.");
  });

  it("seçki id'si yoksa ya da bozuksa kayıt denenmez", async () => {
    expect(await createSelection({}, formData({ ...VALID, id: "" }))).toMatchObject({
      error: INVALID_FORM_ERROR,
    });
    expect(await createSelection({}, formData({ ...VALID, id: "123" }))).toMatchObject({
      error: INVALID_FORM_ERROR,
    });
  });

  it("geçerli seçki create_selection ile kaydedilir, düzenleme ekranına yönlendirilir; geçmiş tarih engellemez (AC-4.1.1-03, AC-4.1.1-04)", async () => {
    rpc.mockResolvedValue({ data: [{ id: SELECTION_ID, updated_at: NEW_VERSION }], error: null });

    await expect(
      createSelection({}, formData({ ...VALID, event_date: "2020-01-01" })),
    ).rejects.toThrow(`NEXT_REDIRECT:/review/selections/${SELECTION_ID}`);

    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledWith("create_selection", {
      p_id: SELECTION_ID,
      p_title: VALID.title,
      p_description: VALID.description,
      p_event_date: "2020-01-01",
    });
  });

  it("boş açıklama boş metin olarak gider (veritabanı null saklar)", async () => {
    rpc.mockResolvedValue({ data: [{ id: SELECTION_ID, updated_at: NEW_VERSION }], error: null });
    await expect(createSelection({}, formData({ ...VALID, description: "  " }))).rejects.toThrow();
    expect(rpc).toHaveBeenCalledWith(
      "create_selection",
      expect.objectContaining({ p_description: "" }),
    );
  });

  it("veritabanı alan hatası ilgili alanda, yetki hatası formun üstünde gösterilir; girilenler korunur (AC-4.1.1-05 · TS-F4.1-005)", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", hint: "title_length" } });
    expect(await createSelection({}, formData(VALID))).toEqual({
      values: { title: VALID.title, description: VALID.description, event_date: VALID.event_date },
      fieldErrors: { title: SELECTION_HINT_MESSAGES.title_length },
    });

    rpc.mockResolvedValue({ data: null, error: { code: "42501", hint: null } });
    expect(await createSelection({}, formData(VALID))).toMatchObject({
      error: SELECTION_NO_ACCESS,
      values: { title: VALID.title },
    });

    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "beklenmeyen" } });
    expect(await createSelection({}, formData(VALID))).toMatchObject({
      error: SELECTION_SAVE_FAILED,
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("createSelection · aynı başlık engellenir (T-170 · AC-4.1.1-03)", () => {
  const OTHER_ID = "00000000-0000-4000-8000-0000000000bb";
  const CREATED = { data: [{ id: SELECTION_ID, updated_at: NEW_VERSION }], error: null };

  function mockRpc(list: { data: unknown; error: unknown }) {
    rpc.mockImplementation(async (name: string) => (name === "list_selections" ? list : CREATED));
  }

  it("etkin bir seçkide aynı başlık varsa kayıt yapılmaz, alanın altında hata döner; girilenler korunur", async () => {
    mockRpc({ data: [{ id: OTHER_ID, title: "  DEMO GÜNÜ   SEÇKİSİ " }], error: null });

    expect(await createSelection({}, formData(VALID))).toEqual({
      values: { title: VALID.title, description: VALID.description, event_date: VALID.event_date },
      fieldErrors: { title: SELECTION_DUPLICATE_TITLE },
    });
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["list_selections"]);
    expect(rpc).toHaveBeenCalledWith("list_selections", {
      p_statuses: ["draft", "published", "closed"],
      p_q: VALID.title,
      p_limit: 100,
      p_offset: 0,
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("Türkçe İ/i ve I/ı farkı yok sayılır (veritabanındaki search_normalize ile aynı)", async () => {
    mockRpc({ data: [{ id: OTHER_ID, title: "ISTANBUL Buluşması" }], error: null });
    expect(
      await createSelection({}, formData({ ...VALID, title: "İstanbul buluşması" })),
    ).toMatchObject({ fieldErrors: { title: SELECTION_DUPLICATE_TITLE } });
  });

  it("aynı id ile tekrar gönderimde seçki kendisiyle eşleşmez", async () => {
    mockRpc({ data: [{ id: SELECTION_ID, title: VALID.title }], error: null });
    await expect(createSelection({}, formData(VALID))).rejects.toThrow(
      `NEXT_REDIRECT:/review/selections/${SELECTION_ID}`,
    );
    expect(redirect).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
  });

  it("yalnızca kısmi eşleşme varsa kayıt yapılır", async () => {
    mockRpc({ data: [{ id: OTHER_ID, title: `${VALID.title} 2` }], error: null });
    await expect(createSelection({}, formData(VALID))).rejects.toThrow();
    expect(redirect).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
  });

  it("ön kontrol okunamazsa ya da fırlatırsa karar veritabanına kalır", async () => {
    mockRpc({ data: null, error: { code: "XX000", message: "okunamadı" } });
    await expect(createSelection({}, formData(VALID))).rejects.toThrow();
    expect(rpc).toHaveBeenCalledWith("create_selection", expect.anything());

    requireProgramTeam.mockRejectedValueOnce(new Error("Yetki kontrolü yapılamadı"));
    mockRpc({ data: [], error: null });
    await expect(createSelection({}, formData(VALID))).rejects.toThrow();
    expect(rpc).toHaveBeenCalledWith("create_selection", expect.anything());
  });

  it("eşzamanlı kayıtta veritabanının 23505 / duplicate_title hatası alan hatasına çevrilir", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "list_selections"
        ? { data: [], error: null }
        : { data: null, error: { code: "23505", hint: "duplicate_title" } },
    );
    expect(await createSelection({}, formData(VALID))).toMatchObject({
      fieldErrors: { title: SELECTION_DUPLICATE_TITLE },
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("copySelection (T-070)", () => {
  const SOURCE_ID = "00000000-0000-4000-8000-0000000000bb";
  const COPY_ID = "00000000-0000-4000-8000-0000000000cc";
  const COPY = {
    id: COPY_ID,
    source_id: SOURCE_ID,
    title: "Demo Günü seçkisi (Kopya)",
    event_date: "2027-04-10",
    // Başlık pencerenin önerisi olarak kaldı (T-170): ad veritabanında benzersiz seçilir.
    title_auto: "1",
  };
  const COPY_VALUES = { title: COPY.title, event_date: COPY.event_date };
  const copied = (skipped: number) => ({
    data: [{ id: COPY_ID, updated_at: NEW_VERSION, copied_count: 3, skipped_count: skipped }],
    error: null,
  });

  it("copy_selection'a formdaki id, kaynak ve tarih gider; öneri başlık boş gider, benzersiz adı veritabanı seçer; kopyaya yönlendirilir (AC-4.1.7-01, -03 · TS-F4.1-036 · T-170)", async () => {
    rpc.mockResolvedValue(copied(0));

    await expect(copySelection({}, formData(COPY))).rejects.toThrow(
      `NEXT_REDIRECT:/review/selections/${COPY_ID}`,
    );
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("copy_selection", {
      p_id: COPY_ID,
      p_source_id: SOURCE_ID,
      p_title: "",
      p_event_date: COPY.event_date,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/review/selections");
  });

  it("elle yazılan başlık önce aranır ve olduğu gibi gider (T-170)", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "list_selections" ? { data: [], error: null } : copied(0),
    );
    await expect(
      copySelection({}, formData({ ...COPY, title: "Bahar Demo Günü", title_auto: "0" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).toHaveBeenCalledWith(
      "copy_selection",
      expect.objectContaining({ p_title: "Bahar Demo Günü" }),
    );
  });

  it("elle yazılan başlık etkin bir seçkiyle çakışırsa kopya denenmez, alanın altında hata döner (T-170 · AC-4.1.1-03)", async () => {
    rpc.mockResolvedValue({
      data: [{ id: SOURCE_ID, title: "bahar demo günü" }],
      error: null,
    });
    expect(
      await copySelection({}, formData({ ...COPY, title: "Bahar Demo Günü", title_auto: "0" })),
    ).toEqual({
      values: { title: "Bahar Demo Günü", event_date: COPY.event_date },
      fieldErrors: { title: SELECTION_DUPLICATE_TITLE },
    });
    expect(rpc).not.toHaveBeenCalledWith("copy_selection", expect.anything());

    rpc.mockImplementation(async (name: string) =>
      name === "list_selections"
        ? { data: [], error: null }
        : { data: null, error: { code: "23505", hint: "duplicate_title" } },
    );
    expect(
      await copySelection({}, formData({ ...COPY, title: "Bahar Demo Günü", title_auto: "0" })),
    ).toMatchObject({ fieldErrors: { title: SELECTION_DUPLICATE_TITLE } });
  });

  it("kaynağın durumu sorulmaz: Arşiv dahil her durumdaki seçki kopyalanır, durum veritabanında Taslak olur (AC-4.1.7-01 · AC-4.1.6-02)", async () => {
    rpc.mockResolvedValue(copied(0));
    await expect(copySelection({}, formData(COPY))).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).not.toHaveBeenCalledWith("get_selection", expect.anything());
  });

  it("alınmayan ürün sayısı yönlendirme adresinde taşınır (AC-4.1.7-02 · TS-F4.1-037)", async () => {
    rpc.mockResolvedValue(copied(2));
    await expect(copySelection({}, formData(COPY))).rejects.toThrow(
      `NEXT_REDIRECT:/review/selections/${COPY_ID}?skipped=2`,
    );
  });

  it("aynı id ile tekrar gönderim aynı p_id'yi taşır (çift kayıt engeli)", async () => {
    rpc.mockResolvedValue(copied(0));
    await expect(copySelection({}, formData(COPY))).rejects.toThrow();
    await expect(copySelection({}, formData(COPY))).rejects.toThrow();
    expect(rpc.mock.calls.map(([, args]) => args.p_id)).toEqual([COPY_ID, COPY_ID]);
  });

  it("Program Ekibi değilse ya da kimlikler bozuksa kopya denenmez; girilenler korunur (ADR v8 §4.2)", async () => {
    isProgramTeam.mockResolvedValue(false);
    expect(await copySelection({}, formData(COPY))).toEqual({
      values: COPY_VALUES,
      error: "Bu sayfa yalnızca Program Ekibine açıktır.",
    });

    isProgramTeam.mockResolvedValue(true);
    expect(await copySelection({}, formData({ ...COPY, id: "" }))).toMatchObject({
      error: INVALID_FORM_ERROR,
    });
    expect(await copySelection({}, formData({ ...COPY, source_id: "x" }))).toMatchObject({
      error: INVALID_FORM_ERROR,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("başlık ve tarih sunucuda da doğrulanır: tarih zorunlu, başlık 3–100 (AC-4.1.7-01)", async () => {
    const result = await copySelection({}, formData({ ...COPY, title: "ab", event_date: "" }));
    expect(result).toEqual({
      values: { title: "ab", event_date: "" },
      fieldErrors: {
        title: "Başlık en az 3 karakter olmalı, şu an 2.",
        event_date: "Etkinlik tarihini seç.",
      },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("kaynak yoksa 'seçki bulunamadı'; hint'ler T-064 metinleriyle alanda, 42501 formun üstünde (AC-4.1.7-01)", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await copySelection({}, formData(COPY))).toEqual({
      values: COPY_VALUES,
      error: SELECTION_NOT_FOUND,
    });

    rpc.mockResolvedValue({ data: null, error: { code: "22023", hint: "title_length" } });
    expect(await copySelection({}, formData(COPY))).toMatchObject({
      fieldErrors: { title: SELECTION_HINT_MESSAGES.title_length },
    });

    rpc.mockResolvedValue({ data: null, error: { code: "22023", hint: "event_date_required" } });
    expect(await copySelection({}, formData(COPY))).toMatchObject({
      fieldErrors: { event_date: SELECTION_HINT_MESSAGES.event_date_required },
    });

    rpc.mockResolvedValue({ data: null, error: { code: "42501", hint: null } });
    expect(await copySelection({}, formData(COPY))).toEqual({
      values: COPY_VALUES,
      error: SELECTION_NO_ACCESS,
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});

const UPDATE_VALID = { ...VALID, updated_at: "2026-12-12T09:00:00.123456+00:00" };
const VALUES = { title: VALID.title, description: VALID.description, event_date: VALID.event_date };

describe("updateSelection", () => {
  it("Program Ekibi değilse yetki hatası döner, girilenler korunur (AC-4.1.3-02)", async () => {
    isProgramTeam.mockResolvedValue(false);
    expect(await updateSelection({}, formData(UPDATE_VALID))).toEqual({
      error: "Bu sayfa yalnızca Program Ekibine açıktır.",
      values: VALUES,
    });
  });

  it("sürüm bilgisi yoksa ya da bozuksa kayıt denenmez; eski ekran üstüne yazamaz (AC-4.1.3-05)", async () => {
    for (const updated_at of ["", "dün", "2026-12-12", "2026-12-12T09:00:00"]) {
      expect(await updateSelection({}, formData({ ...UPDATE_VALID, updated_at }))).toEqual({
        error: INVALID_FORM_ERROR,
        values: VALUES,
      });
    }
    expect(await updateSelection({}, formData({ ...UPDATE_VALID, id: "123" }))).toMatchObject({
      error: INVALID_FORM_ERROR,
    });
  });

  it("geçersiz alanları sunucuda reddeder (AC-4.1.3-02)", async () => {
    const result = await updateSelection(
      {},
      formData({
        ...UPDATE_VALID,
        title: " ",
        description: "x".repeat(301),
        event_date: "2027-02-30",
      }),
    );
    expect(result.fieldErrors).toEqual({
      title: "Başlık gir.",
      description: "Kısa açıklama en fazla 300 karakter olabilir, şu an 301.",
      event_date: "Geçerli bir etkinlik tarihi seç.",
    });
  });

  it("geçerli düzenleme update_selection'a ekranın sürümüyle gider; dönen yeni sürüm ekrana döner (AC-4.1.3-02, -04)", async () => {
    rpc.mockResolvedValue({ data: NEW_VERSION, error: null });
    expect(await updateSelection({}, formData(UPDATE_VALID))).toEqual({
      values: VALUES,
      success: true,
      updated_at: NEW_VERSION,
    });
    expect(rpc).toHaveBeenCalledWith("update_selection", {
      p_id: SELECTION_ID,
      p_updated_at: UPDATE_VALID.updated_at,
      p_title: VALID.title,
      p_description: VALID.description,
      p_event_date: VALID.event_date,
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
  });

  it("null dönüş 'başka biri değiştirdi' demektir; üstüne yazılmaz (AC-4.1.3-05 · TS-F4.1-020)", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await updateSelection({}, formData(UPDATE_VALID))).toEqual({
      values: VALUES,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
  });

  it("başka bir etkin seçkinin başlığı verilemez; seçkinin kendisi sayılmaz (T-170 · AC-4.1.1-03)", async () => {
    const OTHER_ID = "00000000-0000-4000-8000-0000000000bb";
    rpc.mockImplementation(async (name: string) =>
      name === "list_selections"
        ? { data: [{ id: OTHER_ID, title: VALID.title.toUpperCase() }], error: null }
        : { data: NEW_VERSION, error: null },
    );
    expect(await updateSelection({}, formData(UPDATE_VALID))).toEqual({
      values: VALUES,
      fieldErrors: { title: SELECTION_DUPLICATE_TITLE },
    });
    expect(rpc).not.toHaveBeenCalledWith("update_selection", expect.anything());

    rpc.mockImplementation(async (name: string) =>
      name === "list_selections"
        ? { data: [{ id: SELECTION_ID, title: VALID.title }], error: null }
        : { data: NEW_VERSION, error: null },
    );
    expect(await updateSelection({}, formData(UPDATE_VALID))).toMatchObject({ success: true });
  });

  it("eşzamanlı düzenlemede veritabanının 23505 / duplicate_title hatası alan hatasına çevrilir", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "list_selections"
        ? { data: [], error: null }
        : { data: null, error: { code: "23505", hint: "duplicate_title" } },
    );
    expect(await updateSelection({}, formData(UPDATE_VALID))).toEqual({
      values: VALUES,
      fieldErrors: { title: SELECTION_DUPLICATE_TITLE },
    });
  });
});

describe("finishSelectionUpdate", () => {
  it("null sürüm: kayıt yapılmadı, uyarı ve girilen değerler döner; önbellek dokunulmaz (AC-4.1.3-05)", () => {
    expect(finishSelectionUpdate(SELECTION_ID, null, VALUES)).toEqual({
      values: VALUES,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("yeni sürüm: seçki sayfası hemen geçersiz kılınır, sürüm ekrana döner (AC-4.1.3-04)", () => {
    expect(finishSelectionUpdate(SELECTION_ID, NEW_VERSION, VALUES)).toEqual({
      values: VALUES,
      success: true,
      updated_at: NEW_VERSION,
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
  });
});

const PRODUCT_ID = "00000000-0000-4000-8000-0000000000b1";
const PRODUCT_2 = "00000000-0000-4000-8000-0000000000b2";
const VERSION = UPDATE_VALID.updated_at;

describe("ürün işlemleri (T-065, T-066)", () => {
  it("her işlem kendi RPC'sine p_selection_id ve sürümle gider; yeni sürüm döner (AC-4.1.2-03…05, AC-4.1.3-02)", async () => {
    rpc.mockResolvedValue({ data: NEW_VERSION, error: null });
    const ok = { ok: true, updated_at: NEW_VERSION };

    expect(await addSelectionProduct(SELECTION_ID, VERSION, PRODUCT_ID)).toEqual(ok);
    expect(rpc).toHaveBeenLastCalledWith("add_selection_product", {
      p_selection_id: SELECTION_ID,
      p_updated_at: VERSION,
      p_product_id: PRODUCT_ID,
    });

    expect(await removeSelectionProduct(SELECTION_ID, VERSION, PRODUCT_ID)).toEqual(ok);
    expect(rpc).toHaveBeenLastCalledWith("remove_selection_product", {
      p_selection_id: SELECTION_ID,
      p_updated_at: VERSION,
      p_product_id: PRODUCT_ID,
    });

    expect(await reorderSelectionProducts(SELECTION_ID, VERSION, [PRODUCT_2, PRODUCT_ID])).toEqual(
      ok,
    );
    expect(rpc).toHaveBeenLastCalledWith("reorder_selection_products", {
      p_selection_id: SELECTION_ID,
      p_updated_at: VERSION,
      p_product_ids: [PRODUCT_2, PRODUCT_ID],
    });

    expect(await setSelectionProductNote(SELECTION_ID, VERSION, PRODUCT_ID, "  Not  ")).toEqual(ok);
    expect(rpc).toHaveBeenLastCalledWith("set_selection_product_note", {
      p_selection_id: SELECTION_ID,
      p_updated_at: VERSION,
      p_product_id: PRODUCT_ID,
      p_note: "Not",
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
  });

  it("Program Ekibi değilse ya da kimlik/sürüm bozuksa RPC çağrılmaz", async () => {
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await addSelectionProduct(SELECTION_ID, VERSION, PRODUCT_ID)).toEqual({
      ok: false,
      error: "Bu sayfa yalnızca Program Ekibine açıktır.",
    });
    expect(await addSelectionProduct(SELECTION_ID, "dün", PRODUCT_ID)).toEqual({
      ok: false,
      error: INVALID_FORM_ERROR,
    });
    expect(await removeSelectionProduct(SELECTION_ID, VERSION, "x")).toMatchObject({ ok: false });
    expect(await reorderSelectionProducts(SELECTION_ID, VERSION, [])).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("500 karakteri aşan not sunucuda reddedilir (AC-4.1.2-05)", async () => {
    expect(
      await setSelectionProductNote(SELECTION_ID, VERSION, PRODUCT_ID, "x".repeat(501)),
    ).toEqual({ ok: false, error: "Not en fazla 500 karakter olabilir, şu an 501." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("null dönüş: seçki yok, arşivde ya da değişmiş (AC-4.1.3-03, -05)", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await addSelectionProduct(SELECTION_ID, VERSION, PRODUCT_ID)).toEqual({
      ok: false,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["23514", "product_not_published"],
    ["23505", "duplicate_product"],
    ["22023", "order_mismatch"],
    ["22023", "note_length"],
  ] as const)("%s / %s Türkçe metne çevrilir", async (code, hint) => {
    rpc.mockResolvedValue({ data: null, error: { code, hint } });
    expect(await addSelectionProduct(SELECTION_ID, VERSION, PRODUCT_ID)).toEqual({
      ok: false,
      error: SELECTION_HINT_MESSAGES[hint],
    });
  });

  it("42501 yetki metni, bilinmeyen hata genel metin döner", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await removeSelectionProduct(SELECTION_ID, VERSION, PRODUCT_ID)).toEqual({
      ok: false,
      error: SELECTION_NO_ACCESS,
    });
    rpc.mockResolvedValue({ data: null, error: { code: "22023", hint: "bilinmeyen" } });
    expect(await removeSelectionProduct(SELECTION_ID, VERSION, PRODUCT_ID)).toEqual({
      ok: false,
      error: SELECTION_SAVE_FAILED,
    });
  });
});

describe("checkSameSelectionTitle (T-170 · AC-4.1.1-03)", () => {
  it("yalnız etkin (arşivde olmayan) kısmi eşleşenler okunur, tam eşleşme Türkçe harf kuralıyla aranır", async () => {
    rpc.mockResolvedValue({
      data: [{ title: "Demo Günü seçkisi 2" }, { title: "  DEMO GÜNÜ   SEÇKİSİ " }],
      error: null,
    });
    expect(await checkSameSelectionTitle("demo günü seçkisi")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("list_selections", {
      p_statuses: ["draft", "published", "closed"],
      p_q: "demo günü seçkisi",
      p_limit: 100,
      p_offset: 0,
    });
  });

  it("eşleşme yoksa, okunamazsa ya da Program Ekibi değilse hata yok", async () => {
    rpc.mockResolvedValue({ data: [{ title: "Demo Günü seçkisi 2" }], error: null });
    expect(await checkSameSelectionTitle("Demo Günü seçkisi")).toBe(false);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
    expect(await checkSameSelectionTitle("Demo Günü seçkisi")).toBe(false);
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await checkSameSelectionTitle("Demo Günü seçkisi")).toBe(false);
  });
});

describe("yayımlama ve kapatma (T-068)", () => {
  const VERSION = "2026-12-12T09:00:00.123456+00:00";

  it("Yayınla publish_selection'a ekranın sürümüyle gider; yeni sürüm döner, detay ve liste yenilenir (AC-4.1.5-01)", async () => {
    rpc.mockResolvedValue({ data: NEW_VERSION, error: null });

    expect(await publishSelection(SELECTION_ID, VERSION)).toEqual({
      ok: true,
      updated_at: NEW_VERSION,
    });
    expect(rpc).toHaveBeenCalledWith("publish_selection", {
      p_id: SELECTION_ID,
      p_updated_at: VERSION,
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
    expect(revalidatePath).toHaveBeenCalledWith("/review/selections");
  });

  it("ürünsüz seçki sunucuda da reddedilir: no_products ekrandaki metinle döner (AC-4.1.5-01)", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514", hint: "no_products" } });

    expect(await publishSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      error: SELECTION_HINT_MESSAGES.no_products,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("Kapat close_selection'a gider; kapalı seçki yeniden publish_selection ile yayımlanır (AC-4.1.5-04)", async () => {
    rpc.mockResolvedValueOnce({ data: NEW_VERSION, error: null });
    expect(await closeSelection(SELECTION_ID, VERSION)).toEqual({
      ok: true,
      updated_at: NEW_VERSION,
    });
    expect(rpc).toHaveBeenLastCalledWith("close_selection", {
      p_id: SELECTION_ID,
      p_updated_at: VERSION,
    });

    rpc.mockResolvedValueOnce({ data: "2026-12-12T09:10:00.000001+00:00", error: null });
    expect(await publishSelection(SELECTION_ID, NEW_VERSION)).toMatchObject({ ok: true });
    expect(rpc).toHaveBeenLastCalledWith("publish_selection", {
      p_id: SELECTION_ID,
      p_updated_at: NEW_VERSION,
    });
  });

  it("null dönüş: durum uygun değil ya da başka biri değiştirdi; ikinci işlem geçmez (AC-4.1.5-04 · AC-4.1.3-05)", async () => {
    rpc.mockResolvedValue({ data: null, error: null });

    expect(await closeSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
    expect(await publishSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("Program Ekibi değilse ya da kimlik/sürüm bozuksa durum değişmez; geçiş yalnızca sunucuda (AC-4.1.5-05)", async () => {
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await publishSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      error: "Bu sayfa yalnızca Program Ekibine açıktır.",
    });
    expect(await closeSelection("x", VERSION)).toEqual({ ok: false, error: INVALID_FORM_ERROR });
    expect(await publishSelection(SELECTION_ID, "dün")).toEqual({
      ok: false,
      error: INVALID_FORM_ERROR,
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("arşivleme ve geri getirme (T-069)", () => {
  const VERSION = "2026-12-12T09:00:00.123456+00:00";

  /** `get_selection` verilen durumu, diğer RPC'ler `result`'ı döner. */
  function database(status: string | null, result: { data: string | null; error: unknown }) {
    rpc.mockImplementation(async (name: string) =>
      name === "get_selection"
        ? { data: status ? [{ id: SELECTION_ID, status }] : [], error: null }
        : result,
    );
  }

  it.each(["draft", "closed"])(
    "%s seçki archive_selection'a ekranın sürümüyle gider; detay ve liste yenilenir (AC-4.1.6-01 · TS-F4.1-032)",
    async (status) => {
      database(status, { data: NEW_VERSION, error: null });

      expect(await archiveSelection(SELECTION_ID, VERSION)).toEqual({
        ok: true,
        updated_at: NEW_VERSION,
      });
      expect(rpc).toHaveBeenCalledWith("get_selection", { p_id: SELECTION_ID });
      expect(rpc).toHaveBeenLastCalledWith("archive_selection", {
        p_id: SELECTION_ID,
        p_updated_at: VERSION,
      });
      expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
      expect(revalidatePath).toHaveBeenCalledWith("/review/selections");
    },
  );

  it("Yayında seçki sunucuda reddedilir: archive_selection hiç çağrılmaz (AC-4.1.6-01 · TS-F4.1-033)", async () => {
    database("published", { data: NEW_VERSION, error: null });

    expect(await archiveSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      error: SELECTION_ARCHIVE_REQUIRES_CLOSE,
    });
    expect(rpc).not.toHaveBeenCalledWith("archive_selection", expect.anything());
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("durum okunamazsa arşivleme denenmez", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "sentetik" } });

    expect(await archiveSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      error: SELECTION_SAVE_FAILED,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("null dönüş: seçki yok, zaten arşivde ya da başka biri değiştirdi (AC-4.1.3-05 kalıbı)", async () => {
    database("draft", { data: null, error: null });
    expect(await archiveSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });

    rpc.mockReset();
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await unarchiveSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("Geri Getir unarchive_selection'a gider; önceki durum veritabanında döner, ürün işlemi çağrılmaz (AC-4.1.6-03 · TS-F4.1-035)", async () => {
    rpc.mockResolvedValue({ data: NEW_VERSION, error: null });

    expect(await unarchiveSelection(SELECTION_ID, VERSION)).toEqual({
      ok: true,
      updated_at: NEW_VERSION,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("unarchive_selection", {
      p_id: SELECTION_ID,
      p_updated_at: VERSION,
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
    expect(revalidatePath).toHaveBeenCalledWith("/review/selections");
  });

  it("Program Ekibi değilse ya da kimlik/sürüm bozuksa durum değişmez (ADR v8 §4.2)", async () => {
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await archiveSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      error: "Bu sayfa yalnızca Program Ekibine açıktır.",
    });
    expect(await unarchiveSelection("x", VERSION)).toEqual({
      ok: false,
      error: INVALID_FORM_ERROR,
    });
    expect(await archiveSelection(SELECTION_ID, "dün")).toEqual({
      ok: false,
      error: INVALID_FORM_ERROR,
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("unarchiveSelection · başlık çakışması (T-170 · PO kararı 21 Ara)", () => {
  const VERSION = "2026-12-12T09:00:00.123456+00:00";
  const OTHER_ID = "00000000-0000-4000-8000-0000000000bb";
  const DUPLICATE = { data: null, error: { code: "23505", hint: "duplicate_title" } };

  function mockDatabase(unarchive: { data: unknown; error: unknown }, activeTitles: string[]) {
    rpc.mockImplementation(async (name: string) => {
      if (name === "unarchive_selection") return unarchive;
      if (name === "get_selection") return { data: [{ title: "Demo Günü" }], error: null };
      if (name === "list_selections") {
        return { data: activeTitles.map((title) => ({ id: OTHER_ID, title })), error: null };
      }
      return { data: null, error: null };
    });
  }

  it("çakışmada pencere için önerilen ad sunucuda hesaplanır: ilk boş '(N)'", async () => {
    mockDatabase(DUPLICATE, ["Demo Günü", "demo günü (2)", "Demo Günü (4)"]);

    expect(await unarchiveSelection(SELECTION_ID, VERSION)).toEqual({
      ok: false,
      error: SELECTION_UNARCHIVE_TITLE_CONFLICT,
      title_conflict: { suggested_title: "Demo Günü (3)" },
    });
    expect(rpc).toHaveBeenCalledWith(
      "list_selections",
      expect.objectContaining({ p_q: "Demo Günü" }),
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("öneri okunamazsa yine '(2)' önerilir; karar veritabanında kalır", async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === "unarchive_selection") return DUPLICATE;
      if (name === "get_selection") return { data: [{ title: "Demo Günü" }], error: null };
      return { data: null, error: { code: "XX000", message: "okunamadı" } };
    });
    expect(await unarchiveSelection(SELECTION_ID, VERSION)).toMatchObject({
      title_conflict: { suggested_title: "Demo Günü (2)" },
    });
  });

  it("yeni ad unarchive_selection'a p_title olarak kırpılıp gider; başarıda sayfalar yenilenir", async () => {
    mockDatabase({ data: NEW_VERSION, error: null }, []);

    expect(await unarchiveSelection(SELECTION_ID, VERSION, "  Demo Günü (2) ")).toEqual({
      ok: true,
      updated_at: NEW_VERSION,
    });
    expect(rpc).toHaveBeenCalledWith("unarchive_selection", {
      p_id: SELECTION_ID,
      p_updated_at: VERSION,
      p_title: "Demo Günü (2)",
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
    expect(revalidatePath).toHaveBeenCalledWith("/review/selections");
  });

  it("yazılan ad da çakışırsa alan hatası ve yeni öneri döner", async () => {
    mockDatabase(DUPLICATE, ["Demo Günü", "Demo Günü (2)"]);

    expect(await unarchiveSelection(SELECTION_ID, VERSION, "Demo Günü (2)")).toEqual({
      ok: false,
      error: SELECTION_UNARCHIVE_TITLE_CONFLICT,
      title_conflict: { suggested_title: "Demo Günü (3)", field_error: SELECTION_DUPLICATE_TITLE },
    });
  });

  it("yazılan ad geçersizse veritabanına gidilmez, alan hatası döner (sınır oluşturmayla aynı)", async () => {
    expect(await unarchiveSelection(SELECTION_ID, VERSION, "ab")).toEqual({
      ok: false,
      error: SELECTION_UNARCHIVE_TITLE_CONFLICT,
      title_conflict: {
        suggested_title: "ab",
        field_error: "Başlık en az 3 karakter olmalı, şu an 2.",
      },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("çakışma dışındaki hatalar durum eylemleri gibi döner", async () => {
    mockDatabase({ data: null, error: { code: "42501", hint: null } }, []);
    expect(await unarchiveSelection(SELECTION_ID, VERSION, "Demo Günü (2)")).toEqual({
      ok: false,
      error: SELECTION_NO_ACCESS,
    });
    mockDatabase({ data: null, error: null }, []);
    expect(await unarchiveSelection(SELECTION_ID, VERSION, "Demo Günü (2)")).toEqual({
      ok: false,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
  });
});

describe("getSelectionQrPng (T-068 · AC-4.1.5-02)", () => {
  it("PNG sunucuda `?via=qr` taşıyan kısa bağlantıdan üretilir, base64 döner", async () => {
    get_short_link_for_selection.mockResolvedValue({
      code: "AB2CD3EF",
      url: "https://marketplace.divizyon.dev/s/AB2CD3EF",
    });
    qr_png.mockResolvedValue(Buffer.from("png"));

    expect(await getSelectionQrPng(SELECTION_ID)).toEqual({
      ok: true,
      code: "AB2CD3EF",
      png_base64: Buffer.from("png").toString("base64"),
    });
    expect(get_short_link_for_selection).toHaveBeenCalledWith(SELECTION_ID);
    expect(qr_png).toHaveBeenCalledWith("https://marketplace.divizyon.dev/s/AB2CD3EF?via=qr");
  });

  it("Yayında olmayan seçkide kod okunmaz, PNG üretilmez (AC-4.1.5-03)", async () => {
    get_short_link_for_selection.mockResolvedValue(null);

    expect(await getSelectionQrPng(SELECTION_ID)).toEqual({
      ok: false,
      error: SELECTION_QR_UNAVAILABLE,
    });
    expect(qr_png).not.toHaveBeenCalled();
  });

  it("Program Ekibi değilse ya da kimlik bozuksa bağlantı okunmaz", async () => {
    isProgramTeam.mockResolvedValueOnce(false);
    expect(await getSelectionQrPng(SELECTION_ID)).toMatchObject({ ok: false });
    expect(await getSelectionQrPng("x")).toEqual({ ok: false, error: INVALID_FORM_ERROR });
    expect(get_short_link_for_selection).not.toHaveBeenCalled();
  });
});
