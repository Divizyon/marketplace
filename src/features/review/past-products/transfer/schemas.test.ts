import { describe, expect, it } from "vitest";
import { parseTransferForm } from "./schemas";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const GUEST_ID = "22222222-2222-4222-8222-222222222222";

describe("parseTransferForm (T-091)", () => {
  it("geçerli katılımcı ve isteğe bağlı hesapsız üye eşleştirmesini kabul eder", () => {
    const fd = new FormData();
    fd.set("target_user_id", USER_ID);
    fd.set("matched_guest_member_id", GUEST_ID);

    expect(parseTransferForm(fd)).toEqual({
      ok: true,
      data: { target_user_id: USER_ID, matched_guest_member_id: GUEST_ID },
    });
  });

  it("katılımcı seçilmezse hata döner", () => {
    const fd = new FormData();
    const res = parseTransferForm(fd);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.fieldErrors.target_user_id).toBeTruthy();
  });

  it("geçersiz UUID değerlerini reddeder", () => {
    const fd = new FormData();
    fd.set("target_user_id", "not-uuid");
    fd.set("matched_guest_member_id", "also-bad");
    const res = parseTransferForm(fd);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors.target_user_id).toBeTruthy();
      expect(res.fieldErrors.matched_guest_member_id).toBeTruthy();
    }
  });
});
