import { beforeEach, describe, expect, it, vi } from "vitest";
import { notify_server_error } from "./notify";

vi.mock("server-only", () => ({}));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("notify_server_error", () => {
  it("AC-5.1.4-03: 500 için Slack webhook'una bildirim gönderir", async () => {
    const send = vi.fn().mockResolvedValue({ ok: true });
    await expect(
      notify_server_error("GET /api/v1/products", "https://hooks.example/x", send),
    ).resolves.toBe("sent");
    expect(send).toHaveBeenCalledWith(
      "https://hooks.example/x",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("AC-5.1.4-03: webhook yoksa atlanır, gönderilemezse hata adresi yazılmadan kaydedilir", async () => {
    await expect(notify_server_error("e", undefined)).resolves.toBe("skipped");
    const send = vi.fn().mockRejectedValue(new TypeError("https://hooks.example/x fetch failed"));
    await expect(notify_server_error("e", "https://hooks.example/x", send)).resolves.toBe("failed");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("hooks.example");
  });
});
