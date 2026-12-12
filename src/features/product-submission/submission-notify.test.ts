import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailConfig } from "@/shared/email/email-config";

vi.mock("server-only", () => ({}));

const { notify_review_submission } = await import("./submission-notify");

// Sentetik değerler; gerçek adres kullanılmaz.
const GROUP = "program@example.test";
const EVENT = { product_id: "00000000-0000-4000-8000-000000000001", product_name: "Örnek Ürün" };

function config(overrides: Partial<EmailConfig> = {}): EmailConfig {
  return {
    resend_api_key: "re_sentetik",
    from: "Marketplace <no-reply@example.test>",
    allowlist: new Set(),
    app_url: "https://marketplace.example.test",
    review_notify_email: GROUP,
    is_production: true,
    ...overrides,
  };
}

let warn: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const logged = (spy: ReturnType<typeof vi.spyOn>) => JSON.stringify(spy.mock.calls);

describe("notify_review_submission", () => {
  it("grup adresi yoksa göndermez, uyarı yazar", async () => {
    const sender = { send: vi.fn() };
    await notify_review_submission(EVENT, {
      config: config({ review_notify_email: undefined }),
      sender,
    });
    expect(sender.send).not.toHaveBeenCalled();
    expect(logged(warn)).toContain("submission_notify_skipped");
  });

  it("grup adresine konu, metin ve inceleme bağlantısıyla gönderir", async () => {
    const sender = { send: vi.fn().mockResolvedValue({ status: "sent" }) };
    await notify_review_submission(EVENT, { config: config(), sender });
    expect(sender.send).toHaveBeenCalledTimes(1);
    const message = sender.send.mock.calls[0][0];
    expect(message.to).toBe(GROUP);
    expect(message.subject).toBe("İncelemeye yeni ürün gönderildi: Örnek Ürün");
    expect(message.text).toContain(`https://marketplace.example.test/review/${EVENT.product_id}`);
    expect(error).not.toHaveBeenCalled();
  });

  it("gönderim başarısızsa fırlatmaz; adresi maskeli kaydeder", async () => {
    const sender = { send: vi.fn().mockResolvedValue({ status: "failed", error: "x" }) };
    await expect(notify_review_submission(EVENT, { config: config(), sender })).resolves.toBe(
      undefined,
    );
    expect(logged(error)).toContain("submission_notify_send_failed");
    expect(logged(error)).toContain("p***@example.test");
    expect(logged(error)).not.toContain(GROUP);
  });

  it("gönderici fırlatsa da geçişi bozmaz", async () => {
    const sender = { send: vi.fn().mockRejectedValue(new Error("ağ hatası")) };
    await expect(notify_review_submission(EVENT, { config: config(), sender })).resolves.toBe(
      undefined,
    );
    expect(logged(error)).toContain("submission_notify_failed");
    expect(logged(error)).not.toContain(GROUP);
  });
});
