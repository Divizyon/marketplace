import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/permissions", () => ({ requireProgramTeam: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { EMPTY_ACTIVITY_TEXT, SelectionActivityTable } from "./SelectionActivityLog";

describe("SelectionActivityTable (T-068 · AC-4.1.5-05)", () => {
  it("her kayıtta işlem, değişiklik, kişi ve Europe/Istanbul saatiyle tarih gösterir", () => {
    render(
      <SelectionActivityTable
        activity={{
          truncated: false,
          entries: [
            {
              id: 2,
              action: "closed",
              action_label: "Kapatıldı",
              detail: "Yayında → Kapalı",
              actor_name: null,
              created_at: "2026-12-14T21:30:00Z",
            },
            {
              id: 1,
              action: "published",
              action_label: "Yayınlandı",
              detail: null,
              actor_name: "Deneme Kişi",
              created_at: "2026-12-14T09:05:00Z",
            },
          ],
        }}
      />,
    );
    const region = screen.getByRole("region", { name: "İşlem geçmişi" });
    const rows = within(region).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Kapatıldı");
    expect(rows[0]).toHaveTextContent("Yayında → Kapalı");
    expect(rows[0]).toHaveTextContent("Bilinmiyor");
    // 21:30 UTC → 15 Ara 00:30 İstanbul.
    expect(rows[0]).toHaveTextContent(/15 Ara 2026.*00:30/);
    expect(rows[1]).toHaveTextContent("Yayınlandı");
    expect(rows[1]).toHaveTextContent("Deneme Kişi");
    expect(rows[1]).toHaveTextContent(/14 Ara 2026.*12:05/);
    expect(screen.queryByText(/işlem gösteriliyor/)).not.toBeInTheDocument();
  });

  it("kayıt yoksa boş durum metni, sınırda kesildi notu gösterir", () => {
    const { rerender } = render(
      <SelectionActivityTable activity={{ entries: [], truncated: false }} />,
    );
    expect(screen.getByText(EMPTY_ACTIVITY_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    rerender(
      <SelectionActivityTable
        activity={{
          truncated: true,
          entries: [
            {
              id: 1,
              action: "updated",
              action_label: "Bilgiler düzenlendi",
              detail: "Değişen: Başlık",
              actor_name: "Deneme Kişi",
              created_at: "2026-12-14T09:05:00Z",
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("Son 100 işlem gösteriliyor.")).toBeInTheDocument();
  });
});
