import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const serverEnv = vi.fn();
vi.mock("@/lib/env", () => ({ optionalServerEnv: () => serverEnv() }));

const createClient = vi.fn(async () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));

const call_get_product_notification_recipients = vi.fn();
vi.mock("./rpc", () => ({
  call_get_product_notification_recipients: (_c: unknown, product_id: string, proof: string) =>
    call_get_product_notification_recipients(product_id, proof),
}));

const get_product_notification_meta = vi.fn();
vi.mock("./queries", () => ({
  get_product_notification_meta: (product_id: string) => get_product_notification_meta(product_id),
}));

const { notify_decision } = await import("./notify");

const PROOF_KEY = "k".repeat(32);
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const ACTOR_ID = "00000000-0000-4000-8000-0000000000aa";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  serverEnv.mockReturnValue({ MARKETPLACE_APPROVAL_PROOF_KEY: PROOF_KEY });
  call_get_product_notification_recipients.mockResolvedValue({
    ok: true,
    recipients: [
      { user_id: "u1", email: "sahip@example.test", name: "Ürün", surname: "Sahibi" },
      { user_id: "u2", email: "uye@example.test", name: "Ekip", surname: "Üyesi" },
    ],
  });
  get_product_notification_meta.mockResolvedValue({ name: "Test Ürünü", slug: "test-urunu" });
});

describe("notify_decision · onay bildirimleri (T-020)", () => {
  it("onayda kanıtlı RPC çağırır ve tüm ürün üyelerine e-posta gönderir", async () => {
    const send = vi.fn().mockResolvedValue({ status: "sent" });

    await notify_decision(
      {
        kind: "published",
        product_id: PRODUCT_ID,
        actor_id: ACTOR_ID,
        product_name: "Test Ürünü",
        product_slug: "test-urunu",
      },
      {
        sender: { send },
        config: {
          resend_api_key: "re_test",
          from: "no-reply@example.test",
          allowlist: new Set(),
          app_url: "https://marketplace.divizyon.dev",
          is_production: true,
        },
      },
    );

    expect(call_get_product_notification_recipients).toHaveBeenCalledTimes(1);
    const [called_product_id, proof_json] = call_get_product_notification_recipients.mock.calls[0];
    expect(called_product_id).toBe(PRODUCT_ID);
    expect(JSON.parse(proof_json)).toMatchObject({ purpose: "recipients" });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        to: "sahip@example.test",
        subject: "Ürününüz yayımlandı: Test Ürünü",
      }),
    );
    expect(send).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        to: "uye@example.test",
        subject: "Ürününüz yayımlandı: Test Ürünü",
      }),
    );
  });

  it("revizyon onayında ayrı konu ve metinle gönderir", async () => {
    const send = vi.fn().mockResolvedValue({ status: "sent" });

    await notify_decision(
      {
        kind: "revision_approved",
        product_id: PRODUCT_ID,
        actor_id: ACTOR_ID,
        product_name: "Test Ürünü",
        product_slug: "test-urunu",
      },
      {
        sender: { send },
        config: {
          resend_api_key: undefined,
          from: undefined,
          allowlist: new Set(),
          app_url: undefined,
          is_production: true,
        },
      },
    );

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Ürün güncellemeniz onaylandı: Test Ürünü",
      }),
    );
  });

  it("kanıt anahtarı eksikse RPC çağrılmaz ve hata fırlatmaz", async () => {
    serverEnv.mockReturnValue({});
    const send = vi.fn();

    await expect(
      notify_decision(
        { kind: "published", product_id: PRODUCT_ID, actor_id: ACTOR_ID },
        { sender: { send } },
      ),
    ).resolves.toBeUndefined();
    expect(call_get_product_notification_recipients).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("RPC hata verirse veya tek alıcı başarısız olursa hata fırlatmaz", async () => {
    call_get_product_notification_recipients.mockResolvedValue({
      ok: false,
      error: { message: "23514" },
    });
    const send = vi.fn();

    await expect(
      notify_decision(
        { kind: "published", product_id: PRODUCT_ID, actor_id: ACTOR_ID },
        { sender: { send } },
      ),
    ).resolves.toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });
});

describe("notify_decision · ret bildirimleri (T-021)", () => {
  it("başvuru reddinde gerekçe ve işaretli alanlarla tüm üyelere e-posta gönderir", async () => {
    const send = vi.fn().mockResolvedValue({ status: "sent" });

    await notify_decision(
      {
        kind: "rejected",
        product_id: PRODUCT_ID,
        actor_id: ACTOR_ID,
        reason: "Ekran görüntüleri güncel arayüzle uyuşmuyor.",
        rejected_fields: ["description", "links"],
      },
      {
        sender: { send },
        config: {
          resend_api_key: "re_test",
          from: "no-reply@example.test",
          allowlist: new Set(),
          app_url: "https://marketplace.divizyon.dev",
          is_production: true,
        },
      },
    );

    expect(get_product_notification_meta).toHaveBeenCalledWith(PRODUCT_ID);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "sahip@example.test",
        subject: "Ürününüz geri çevrildi: Test Ürünü",
      }),
    );
    const body = send.mock.calls[0][0].text as string;
    expect(body).toContain("Ekran görüntüleri güncel arayüzle uyuşmuyor.");
    expect(body).toContain("Bağlantılar");
    expect(body).toContain(`https://marketplace.divizyon.dev/products/${PRODUCT_ID}`);
  });

  it("revizyon reddinde ayrı metinle gönderir", async () => {
    const send = vi.fn().mockResolvedValue({ status: "sent" });

    await notify_decision(
      {
        kind: "revision_rejected",
        product_id: PRODUCT_ID,
        actor_id: ACTOR_ID,
        product_name: "Test Ürünü",
        revision_id: "00000000-0000-4000-8000-000000000021",
        reason: "Revizyondaki açıklama eksik.",
        rejected_fields: null,
      },
      {
        sender: { send },
        config: {
          resend_api_key: undefined,
          from: undefined,
          allowlist: new Set(),
          app_url: undefined,
          is_production: true,
        },
      },
    );

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Ürün güncellemeniz geri çevrildi: Test Ürünü",
      }),
    );
  });
});
