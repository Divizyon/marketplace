import type { PostgrestError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  call_approve_product_revision,
  call_get_product_notification_recipients,
  call_publish_product,
  call_reject_product,
  call_reject_product_revision,
  to_decision_result,
} = await import("./rpc");

const NEW_VERSION = "2026-12-08T10:05:00.654321+00:00";
const error = (code: string) =>
  ({ code, message: `hata ${code}`, details: "", hint: "", name: "" }) as unknown as PostgrestError;

// PostgREST sorgu kurucusu gibi: `await` edilebilir, `setHeader` zincirlenir.
let response: { data: unknown; error: ReturnType<typeof error> | null };
const setHeader = vi.fn();
const builder = {
  setHeader: (...args: unknown[]) => {
    setHeader(...args);
    return builder;
  },
  then: (resolve: (value: typeof response) => unknown) => resolve(response),
};
const rpc = vi.fn(() => builder);
const schema = vi.fn(() => ({ rpc }));
const supabase = { schema } as never;

beforeEach(() => {
  vi.clearAllMocks();
  response = { data: NEW_VERSION, error: null };
});

describe("to_decision_result · dönüş ve hata kodu eşlemesi", () => {
  it("yeni sürüm metni → başarı (metin aynen)", () => {
    expect(to_decision_result(NEW_VERSION, null)).toEqual({ ok: true, updated_at: NEW_VERSION });
  });

  it("null → conflict (yetki, durum ya da sürüm tutmadı)", () => {
    expect(to_decision_result(null, null)).toEqual({ ok: false, kind: "conflict" });
  });

  it("42501 + hint own_team_product → own_team_product (unauthenticated değil)", () => {
    const own_team = Object.assign(error("42501"), { hint: "own_team_product" });
    expect(to_decision_result(null, own_team)).toEqual({ ok: false, kind: "own_team_product" });
  });

  it("42501 (hint'siz) → unauthenticated", () => {
    expect(to_decision_result(null, error("42501"))).toEqual({
      ok: false,
      kind: "unauthenticated",
    });
  });

  it("22023 → invalid_parameter", () => {
    expect(to_decision_result(null, error("22023"))).toMatchObject({
      ok: false,
      kind: "invalid_parameter",
    });
  });

  it("23514 → not_publishable", () => {
    expect(to_decision_result(null, error("23514"))).toMatchObject({
      ok: false,
      kind: "not_publishable",
    });
  });

  it("diğer kodlar → rpc", () => {
    expect(to_decision_result(null, error("PGRST202"))).toMatchObject({ ok: false, kind: "rpc" });
  });
});

describe("RPC sarmalayıcıları", () => {
  const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
  const REVISION_ID = "00000000-0000-4000-8000-000000000021";
  const V1 = "2026-12-08T10:00:00.123456+00:00";

  it("publish_product: marketplace şeması, argümanlar aynen, kanıt yalnız bu çağrıya başlık", async () => {
    const args = { p_product_id: PRODUCT_ID, p_updated_at: V1, p_partner_approved: true };
    await expect(call_publish_product(supabase, args, '{"k":1}')).resolves.toEqual({
      ok: true,
      updated_at: NEW_VERSION,
    });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledWith("publish_product", args);
    expect(setHeader).toHaveBeenCalledWith("x-marketplace-approval-proof", '{"k":1}');
  });

  it("approve_product_revision: kanıt başlığıyla çağrılır, hatayı eşler", async () => {
    response = { data: null, error: error("23514") };
    const args = { p_revision_id: REVISION_ID, p_updated_at: V1, p_partner_approved: false };
    await expect(call_approve_product_revision(supabase, args, "p")).resolves.toMatchObject({
      kind: "not_publishable",
    });
    expect(rpc).toHaveBeenCalledWith("approve_product_revision", args);
    expect(setHeader).toHaveBeenCalledWith("x-marketplace-approval-proof", "p");
  });

  it("reject_product ve reject_product_revision başlıksız çağrılır", async () => {
    const reason = "Gerekçe yeterince uzun bir düz metin.";
    await call_reject_product(supabase, {
      p_product_id: PRODUCT_ID,
      p_updated_at: V1,
      p_reason: reason,
      p_rejected_fields: ["name"],
    });
    response = { data: null, error: null };
    await expect(
      call_reject_product_revision(supabase, {
        p_revision_id: REVISION_ID,
        p_updated_at: V1,
        p_reason: reason,
        p_rejected_fields: null,
      }),
    ).resolves.toEqual({ ok: false, kind: "conflict" });
    expect(rpc).toHaveBeenNthCalledWith(1, "reject_product", expect.any(Object));
    expect(rpc).toHaveBeenNthCalledWith(2, "reject_product_revision", expect.any(Object));
    expect(setHeader).not.toHaveBeenCalled();
  });

  it("get_product_notification_recipients: kanıt başlığıyla çağrılır ve listeyi döner", async () => {
    const recipients = [
      { user_id: "u1", email: "sahip@example.test", name: "Ürün", surname: "Sahibi" },
    ];
    response = { data: recipients, error: null };
    await expect(
      call_get_product_notification_recipients(supabase, PRODUCT_ID, '{"purpose":"recipients"}'),
    ).resolves.toEqual({ ok: true, recipients });
    expect(schema).toHaveBeenCalledWith("marketplace");
    expect(rpc).toHaveBeenCalledWith("get_product_notification_recipients", {
      p_product_id: PRODUCT_ID,
    });
    expect(setHeader).toHaveBeenCalledWith(
      "x-marketplace-approval-proof",
      '{"purpose":"recipients"}',
    );
  });
});
