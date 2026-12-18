import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/env", () => ({
  optionalServerEnv: () => ({ MARKETPLACE_APPROVAL_PROOF_KEY: undefined }),
}));
vi.mock("./rpc", () => ({
  getOwnershipTransferRecipientRpc: vi.fn(),
}));

import type { EmailMessage, EmailSendResult, EmailSender } from "@/shared/email/email";
import type { EmailConfig } from "@/shared/email/email-config";
import { buildPastProductTransferEmail } from "./email";
import { buildTransferRecipientProof, notifyPastProductTransfer } from "./notify";

const PRODUCT_ID = "33333333-3333-4333-8333-333333333333";
const TARGET_USER_ID = "11111111-1111-4111-8111-111111111111";
const ACTOR_ID = "99999999-9999-4999-8999-999999999999";

const BASE_CONFIG: EmailConfig = {
  resend_api_key: undefined,
  from: undefined,
  allowlist: new Set(),
  app_url: "https://marketplace.divizyon.dev",
  is_production: true,
};

function makeSender(result: EmailSendResult = { status: "sent" }) {
  const sent: EmailMessage[] = [];
  const sender: EmailSender = {
    send: vi.fn(async (msg) => {
      sent.push(msg);
      return result;
    }),
  };
  return { sender, sent };
}

describe("past-products transfer email & notify (T-091)", () => {
  it("e-posta şablonu ürün adı ve ekip bağlantısını içerir", () => {
    const content = buildPastProductTransferEmail({
      product_id: PRODUCT_ID,
      product_name: "Test Ürünü",
      app_url: "https://marketplace.divizyon.dev",
    });

    expect(content.subject).toBe("Ürün yönetimi size devredildi: Test Ürünü");
    expect(content.text).toContain('"Test Ürünü" ürününün yönetimi Program Ekibi tarafından size devredildi.');
    expect(content.text).toContain(
      `https://marketplace.divizyon.dev/products/${PRODUCT_ID}/team`,
    );
  });

  it("sunucu kanıtı beklenen JSON ve 64 hex imza biçiminde üretilir", () => {
    const key = "a".repeat(32);
    const raw = buildTransferRecipientProof(
      { user_id: ACTOR_ID.toUpperCase(), product_id: PRODUCT_ID.toUpperCase() },
      key,
      1_765_450_000_000,
    );
    const parsed = JSON.parse(raw) as { purpose: string; expiresAt: number; signature: string };
    expect(parsed.purpose).toBe("ownership_transfer_recipient");
    expect(parsed.expiresAt).toBe(1_765_450_030);
    expect(parsed.signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it("alıcı bulunduğunda devralana e-posta gönderir", async () => {
    const { sender, sent } = makeSender();

    await notifyPastProductTransfer(
      {
        product_id: PRODUCT_ID,
        target_user_id: TARGET_USER_ID,
        actor_id: ACTOR_ID,
        product_name: "Geçmiş Ürün",
      },
      {
        get_recipient: async () => ({
          ok: true,
          recipient: { user_id: TARGET_USER_ID, email: "alici@divizyon.dev" },
        }),
        config: BASE_CONFIG,
        sender,
      },
    );

    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("alici@divizyon.dev");
    expect(sent[0]?.subject).toContain("Geçmiş Ürün");
  });

  it("gönderim başarısız olduğunda fırlatmaz ve e-postayı maskeli loglar", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { sender } = makeSender({ status: "failed", error: "resend_500" });

    await expect(
      notifyPastProductTransfer(
        {
          product_id: PRODUCT_ID,
          target_user_id: TARGET_USER_ID,
          actor_id: ACTOR_ID,
          product_name: "Geçmiş Ürün",
        },
        {
          get_recipient: async () => ({
            ok: true,
            recipient: { user_id: TARGET_USER_ID, email: "alici@divizyon.dev" },
          }),
          config: BASE_CONFIG,
          sender,
        },
      ),
    ).resolves.toBeUndefined();

    expect(errSpy).toHaveBeenCalled();
    const logged = errSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("a***@divizyon.dev");
    expect(logged).not.toContain("alici@divizyon.dev");
    errSpy.mockRestore();
  });

  it("sender beklenmedik hata fırlatsa bile devri bozmaz", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sender: EmailSender = {
      send: vi.fn(async () => {
        throw new Error("network down");
      }),
    };

    await expect(
      notifyPastProductTransfer(
        {
          product_id: PRODUCT_ID,
          target_user_id: TARGET_USER_ID,
          actor_id: ACTOR_ID,
          product_name: "Geçmiş Ürün",
        },
        {
          get_recipient: async () => ({
            ok: true,
            recipient: { user_id: TARGET_USER_ID, email: "alici@divizyon.dev" },
          }),
          config: BASE_CONFIG,
          sender,
        },
      ),
    ).resolves.toBeUndefined();

    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("kanıt anahtarı eksikse veya alıcı uyuşmuyorsa gönderimi atlar", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sender, sent } = makeSender();

    await notifyPastProductTransfer(
      { product_id: PRODUCT_ID, target_user_id: TARGET_USER_ID, actor_id: ACTOR_ID },
      { proof_key: "kisa", config: BASE_CONFIG, sender },
    );

    await notifyPastProductTransfer(
      {
        product_id: PRODUCT_ID,
        target_user_id: TARGET_USER_ID,
        actor_id: ACTOR_ID,
        product_name: "X",
      },
      {
        get_recipient: async () => ({
          ok: true,
          recipient: { user_id: "00000000-0000-4000-8000-000000000000", email: "baska@divizyon.dev" },
        }),
        config: BASE_CONFIG,
        sender,
      },
    );

    expect(sent).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalledTimes(2);
    warnSpy.mockRestore();
  });
});
