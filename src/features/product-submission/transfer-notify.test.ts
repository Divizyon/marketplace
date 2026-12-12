import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailConfig } from "@/shared/email/email-config";
import type { EmailMessage, EmailSendResult, EmailSender } from "@/shared/email/email";

vi.mock("server-only", () => ({}));

// Veritabanına gidilmez; veriler sentetiktir, gerçek gönderim yapılmaz.
const products_name = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    schema: () => ({
      from: () => {
        const query = {
          select: () => query,
          eq: () => query,
          maybeSingle: () => Promise.resolve({ data: { name: products_name() }, error: null }),
        };
        return query;
      },
    }),
  }),
}));

let proof_key: string | undefined;
vi.mock("@/lib/env", () => ({
  optionalServerEnv: () => ({ MARKETPLACE_APPROVAL_PROOF_KEY: proof_key }),
}));

const getActiveParticipants = vi.fn();
vi.mock("./team-queries", () => ({ getActiveParticipants: () => getActiveParticipants() }));

const getOwnershipTransferRecipient = vi.fn();
vi.mock("./team-rpc", () => ({
  getOwnershipTransferRecipient: (...a: unknown[]) => getOwnershipTransferRecipient(...a),
}));

const { notify_ownership_transfer } = await import("./transfer-notify");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const OLD_OWNER = "00000000-0000-4000-8000-00000000000a";
const NEW_OWNER = "00000000-0000-4000-8000-00000000000b";

const EVENT = {
  product_id: PRODUCT_ID,
  new_owner_id: NEW_OWNER,
  actor_id: OLD_OWNER,
  product_name: "Görev Takip",
  previous_owner_name: "Ayşe Yılmaz",
};

const RECIPIENT = { user_id: NEW_OWNER, email: "yeni.sahip@example.test" };

const CONFIG: EmailConfig = {
  resend_api_key: undefined,
  from: undefined,
  allowlist: new Set(),
  app_url: "https://marketplace.example.test",
  is_production: false,
};

function fake_sender(result: EmailSendResult = { status: "sent" }) {
  const sent: EmailMessage[] = [];
  const sender: EmailSender = {
    send: vi.fn(async (message: EmailMessage) => {
      sent.push(message);
      return result;
    }),
  };
  return { sender, sent };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  proof_key = "a".repeat(32);
  products_name.mockReturnValue("Görev Takip");
  getActiveParticipants.mockResolvedValue({
    ok: true,
    data: [{ id: OLD_OWNER, fullName: "Ayşe Yılmaz" }],
  });
  getOwnershipTransferRecipient.mockResolvedValue({ ok: true, recipient: RECIPIENT });
});

describe("notify_ownership_transfer (T-017 · AC-1.7.2-03)", () => {
  it("yeni sahibin adresine devir e-postası gönderir", async () => {
    const { sender, sent } = fake_sender();
    await notify_ownership_transfer(EVENT, { sender, config: CONFIG });

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("yeni.sahip@example.test");
    expect(sent[0].subject).toBe("Ürün sahipliği size devredildi: Görev Takip");
    expect(sent[0].text).toContain("Ayşe Yılmaz tarafından");
    expect(sent[0].text).toContain(`/products/${PRODUCT_ID}/team`);
  });

  it("alıcı, devri yapan adına imzalı kanıtla okunur (purpose: ownership_transfer_recipient)", async () => {
    const { sender } = fake_sender();
    await notify_ownership_transfer(EVENT, { sender, config: CONFIG });

    expect(getOwnershipTransferRecipient).toHaveBeenCalledTimes(1);
    const [, product_id, proof] = getOwnershipTransferRecipient.mock.calls[0];
    expect(product_id).toBe(PRODUCT_ID);
    const header = JSON.parse(proof as string);
    expect(header.purpose).toBe("ownership_transfer_recipient");
    expect(header.signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it("olayda ad yoksa ürün adı ve devreden kişinin adı okunur", async () => {
    const { sender, sent } = fake_sender();
    await notify_ownership_transfer(
      { product_id: PRODUCT_ID, new_owner_id: NEW_OWNER, actor_id: OLD_OWNER },
      { sender, config: CONFIG },
    );
    expect(sent[0].subject).toBe("Ürün sahipliği size devredildi: Görev Takip");
    expect(sent[0].text).toContain("Ayşe Yılmaz tarafından");
  });

  it("kanıt anahtarı yoksa alıcı okunmaz ve gönderim yapılmaz", async () => {
    proof_key = undefined;
    const { sender } = fake_sender();
    await notify_ownership_transfer(EVENT, { sender, config: CONFIG });
    expect(getOwnershipTransferRecipient).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("alıcı okunamazsa (ör. 23514) gönderim yapılmaz, hata kaydedilir ve fırlatılmaz", async () => {
    getOwnershipTransferRecipient.mockResolvedValue({
      ok: false,
      error: { code: "23514", message: "kanıt" },
    });
    const { sender } = fake_sender();
    await expect(
      notify_ownership_transfer(EVENT, { sender, config: CONFIG }),
    ).resolves.toBeUndefined();
    expect(sender.send).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it("boş sonuçta (süre, sahiplik ya da adres koşulu) gönderim yapılmaz", async () => {
    getOwnershipTransferRecipient.mockResolvedValue({ ok: true, recipient: null });
    const { sender } = fake_sender();
    await notify_ownership_transfer(EVENT, { sender, config: CONFIG });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("dönen alıcı bu devirdeki yeni sahip değilse gönderim yapılmaz", async () => {
    getOwnershipTransferRecipient.mockResolvedValue({
      ok: true,
      recipient: { user_id: "00000000-0000-4000-8000-00000000000c", email: "baska@example.test" },
    });
    const { sender } = fake_sender();
    await notify_ownership_transfer(EVENT, { sender, config: CONFIG });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("gönderim başarısızsa adres maskelenerek kaydedilir, fırlatılmaz", async () => {
    const { sender } = fake_sender({ status: "failed", error: "resend_error" });
    await expect(
      notify_ownership_transfer(EVENT, { sender, config: CONFIG }),
    ).resolves.toBeUndefined();
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).toContain("y***@example.test");
    expect(logged).not.toContain("yeni.sahip@example.test");
  });

  it("alıcı okuma fırlatsa bile bildirim fırlatmaz (devir geri alınmaz)", async () => {
    getOwnershipTransferRecipient.mockRejectedValue(new Error("beklenmeyen"));
    const { sender } = fake_sender();
    await expect(
      notify_ownership_transfer(EVENT, { sender, config: CONFIG }),
    ).resolves.toBeUndefined();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("eksik bağlamda alıcı okunmaz", async () => {
    const { sender } = fake_sender();
    await notify_ownership_transfer({ ...EVENT, new_owner_id: "" }, { sender, config: CONFIG });
    expect(getOwnershipTransferRecipient).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });
});
