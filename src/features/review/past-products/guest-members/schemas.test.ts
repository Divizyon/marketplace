import { describe, expect, it } from "vitest";
import {
  formatGuestShowcasePreview,
  normalizeGuestName,
  parseGuestMemberForm,
} from "./schemas";

describe("guest-members schemas (T-090)", () => {
  it("ad-soyad ve isteğe bağlı rolü doğrular, 100 karakter üstünü reddeder", () => {
    const fd = new FormData();
    fd.set("full_name", "  Deniz Kaya  ");
    fd.set("project_role", "frontend");
    expect(parseGuestMemberForm(fd)).toEqual({
      ok: true,
      data: { full_name: "Deniz Kaya", project_role: "frontend", guest_id: null },
    });

    const tooLong = new FormData();
    tooLong.set("full_name", "a".repeat(101));
    const res = parseGuestMemberForm(tooLong);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.fieldErrors.full_name).toBeTruthy();
  });

  it("Türkçe büyük/küçük harf duyarsız ad normalleştirmesi yapar", () => {
    expect(normalizeGuestName("İREM YILMAZ")).toBe(normalizeGuestName("irem yılmaz"));
  });

  it("vitrin önizlemesinde izin kapalıyken Ekip üyesi · rol, açıkken düz metin ad gösterir", () => {
    expect(formatGuestShowcasePreview("Deniz Kaya", "Frontend", false)).toBe(
      "Ekip üyesi · Frontend",
    );
    expect(formatGuestShowcasePreview("Deniz Kaya", null, false)).toBe("Ekip üyesi");
    expect(formatGuestShowcasePreview("Deniz Kaya", "Frontend", true)).toBe(
      "Deniz Kaya · Frontend",
    );
  });
});
