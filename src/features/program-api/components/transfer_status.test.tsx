import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { get_transfer_status } = vi.hoisted(() => ({ get_transfer_status: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("../monitor-queries", () => ({ get_transfer_status }));

import { TransferStatus } from "./transfer_status";

async function renderStatus() {
  render(await TransferStatus());
}

beforeEach(() => vi.clearAllMocks());

describe("TransferStatus", () => {
  it("AC-5.1.4-03: son başarılı aktarımı ve son hataları gösterir, hata metni göstermez", async () => {
    get_transfer_status.mockResolvedValue({
      ok: true,
      data: {
        last_success_at: "2026-12-11T07:30:00Z",
        errors: [
          { created_at: "2026-12-11T07:00:00Z", endpoint: "GET /api/v1/products", status: 500 },
        ],
      },
    });
    await renderStatus();
    expect(screen.getByText("11 Ara 2026 10:30")).toBeInTheDocument();
    expect(screen.getByText("GET /api/v1/products")).toBeInTheDocument();
    expect(screen.getByText("500 · Sunucu hatası")).toBeInTheDocument();
  });

  it("AC-5.1.4-03: boş durumları gösterir", async () => {
    get_transfer_status.mockResolvedValue({
      ok: true,
      data: { last_success_at: null, errors: [] },
    });
    await renderStatus();
    expect(screen.getByText("Henüz başarılı aktarım yok.")).toBeInTheDocument();
    expect(screen.getByText("Kayıtlı hata yok.")).toBeInTheDocument();
  });

  it("AC-5.1.4-03: okuma hatasında hata kutusu gösterir", async () => {
    get_transfer_status.mockResolvedValue({ ok: false, error: "Aktarım durumu yüklenemedi." });
    await renderStatus();
    expect(screen.getByRole("alert")).toHaveTextContent("Aktarım durumu yüklenemedi.");
  });
});
