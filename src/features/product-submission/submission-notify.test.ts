import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { buildSubmissionMessage, escapeSlackText, notifyReviewSubmission } =
  await import("./submission-notify");

// Sentetik değerler; gerçek webhook adresi kullanılmaz.
const WEBHOOK = "https://hooks.example.test/sentetik";
const NOTICE = { productId: "00000000-0000-4000-8000-000000000001", productName: "Örnek <Ürün>" };

let warn: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const logged = (spy: ReturnType<typeof vi.spyOn>) => JSON.stringify(spy.mock.calls);

describe("buildSubmissionMessage", () => {
  it("ürün adındaki Slack özel karakterlerini kaçırır", () => {
    expect(escapeSlackText("a & <b>")).toBe("a &amp; &lt;b&gt;");
    expect(buildSubmissionMessage(NOTICE).text).toBe(
      "İncelemeye yeni ürün gönderildi: Örnek &lt;Ürün&gt;",
    );
  });
});

describe("notifyReviewSubmission", () => {
  it("adres yoksa istek atmaz, uyarı yazar", async () => {
    const send = vi.fn();
    expect(await notifyReviewSubmission(NOTICE, undefined, send)).toBe("skipped");
    expect(send).not.toHaveBeenCalled();
    expect(logged(warn)).toContain("submission_notification_skipped");
  });

  it("JSON gövdeyi zaman aşımıyla gönderir", async () => {
    const send = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    expect(await notifyReviewSubmission(NOTICE, WEBHOOK, send)).toBe("sent");
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(WEBHOOK);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(buildSubmissionMessage(NOTICE));
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("HTTP hatasını kaydeder, fırlatmaz; adresi kayda yazmaz", async () => {
    const send = vi.fn().mockResolvedValue(new Response("no", { status: 500 }));
    expect(await notifyReviewSubmission(NOTICE, WEBHOOK, send)).toBe("failed");
    expect(logged(error)).toContain("submission_notification_failed");
    expect(logged(error)).toContain("500");
    expect(logged(error)).not.toContain(WEBHOOK);
  });

  it("ağ hatası ve zaman aşımı geçişi bozmaz", async () => {
    const send = vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    expect(await notifyReviewSubmission(NOTICE, WEBHOOK, send)).toBe("failed");
    expect(logged(error)).toContain("TimeoutError");
    expect(logged(error)).not.toContain(WEBHOOK);
  });
});
