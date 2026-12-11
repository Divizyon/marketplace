import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSelection, updateSelection } from "./actions";
import { INVALID_FORM_ERROR, SELECTION_STALE_ERROR, SELECTION_STORAGE_PENDING } from "./types";
import { finishSelectionUpdate } from "./update-result";

const { isProgramTeam, revalidatePath } = vi.hoisted(() => ({
  isProgramTeam: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/auth/permissions", () => ({
  isProgramTeam,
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

beforeEach(() => {
  vi.clearAllMocks();
  isProgramTeam.mockResolvedValue(true);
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

  it("geçmiş tarih ve geçerli alanlar doğrulamadan geçer; veri katmanı bağlanana kadar değerler korunur (AC-4.1.1-03, AC-4.1.1-05)", async () => {
    const result = await createSelection({}, formData({ ...VALID, event_date: "2020-01-01" }));

    expect(result.fieldErrors).toBeUndefined();
    expect(result).toEqual({
      error: SELECTION_STORAGE_PENDING,
      values: { title: VALID.title, description: VALID.description, event_date: "2020-01-01" },
    });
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

  it("geçerli düzenleme doğrulamadan geçer; veri katmanı bağlanana kadar değerler korunur", async () => {
    expect(await updateSelection({}, formData(UPDATE_VALID))).toEqual({
      error: SELECTION_STORAGE_PENDING,
      values: VALUES,
    });
  });
});

describe("finishSelectionUpdate", () => {
  it("null sonuç: başka biri değiştirdi, üstüne yazılmadı, önbellek dokunulmaz (AC-4.1.3-05 · TS-F4.1-020)", () => {
    expect(finishSelectionUpdate(SELECTION_ID, null, VALUES)).toEqual({
      stale: true,
      error: SELECTION_STALE_ERROR,
      values: VALUES,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("başarıda seçki sayfası hemen geçersiz kılınır ve yeni sürüm döner (AC-4.1.3-04)", () => {
    const version = "2026-12-12T09:05:00.654321+00:00";
    expect(finishSelectionUpdate(SELECTION_ID, version, VALUES)).toEqual({
      success: true,
      updated_at: version,
      values: VALUES,
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/review/selections/${SELECTION_ID}`);
  });
});
