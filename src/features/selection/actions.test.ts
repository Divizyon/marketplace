import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSelection } from "./actions";
import { INVALID_FORM_ERROR, SELECTION_STORAGE_PENDING } from "./types";

const { isProgramTeam } = vi.hoisted(() => ({ isProgramTeam: vi.fn() }));

vi.mock("server-only", () => ({}));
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
