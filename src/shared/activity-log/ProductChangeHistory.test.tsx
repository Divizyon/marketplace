// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";
import { ProductChangeHistory } from "./ProductChangeHistory";
import type { ProductHistoryPage, ProductHistorySummary } from "./types";

afterEach(cleanup);

const HISTORY: ProductHistorySummary = {
  created_by: { actor_id: "u-1", actor_name: "Emine Küçcük", at: "2026-12-10T09:00:00Z" },
  last_edited_by: { actor_id: "u-2", actor_name: "Yankı Kılıç", at: "2026-12-13T12:00:00Z" },
  entries: [
    {
      id: 25,
      action: "product_updated",
      action_label: "Ürün alanları güncellendi",
      actor_id: "u-2",
      actor_name: "Yankı Kılıç",
      created_at: "2026-12-13T12:00:00Z",
      changes: [{ field: "name", field_label: "Ad", from: "Eski Ad", to: "Yeni Ad" }],
    },
  ],
};

describe("ProductChangeHistory", () => {
  it("ekleyen, son düzenleyen ve alan bazında eski → yeni farkını salt okunur gösterir", () => {
    render(<ProductChangeHistory history={HISTORY} />);

    expect(screen.getByText("İşlem geçmişi")).toBeTruthy();
    expect(screen.getByText(/Emine Küçcük/)).toBeTruthy();
    expect(screen.getAllByText(/Yankı Kılıç/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Eski Ad → Yeni Ad/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("boş geçmişte 'Henüz işlem kaydı yok.' mesajını gösterir", () => {
    render(
      <ProductChangeHistory
        initial_page={{ entries: [], has_more: false, next_before_id: null }}
      />,
    );

    expect(screen.getByText("Henüz işlem kaydı yok.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Daha fazla" })).toBeNull();
  });

  it("maskesiz kayıtta kişi adını, maskeli kayıtta RPC'nin döndürdüğü metni gösterir", () => {
    const page: ProductHistoryPage = {
      has_more: false,
      next_before_id: null,
      entries: [
        {
          id: 50,
          action: "published",
          action_label: "Yayımlandı",
          actor_id: "u-2",
          actor_name: "Pelin Program",
          actor_is_masked: false,
          created_at: "2026-12-17T10:00:00Z",
          changes: [],
        },
        {
          id: 49,
          action: "archived",
          action_label: "Arşivlendi",
          actor_id: null,
          actor_name: "RPC Maskeli Etiketi",
          actor_is_masked: true,
          created_at: "2026-12-17T09:00:00Z",
          changes: [],
        },
      ],
    };

    render(<ProductChangeHistory initial_page={page} />);

    const unmasked = screen.getByText("Pelin Program");
    const masked = screen.getByText("RPC Maskeli Etiketi");
    expect(unmasked.getAttribute("data-masked")).toBeNull();
    expect(masked.getAttribute("data-masked")).toBe("true");
  });

  it("Daha fazla düğmesiyle eski kayıtları ekler ve erişilebilirlik duyurusu yapar", async () => {
    const firstPage: ProductHistoryPage = {
      has_more: true,
      next_before_id: 20,
      entries: [
        {
          id: 20,
          action: "submitted",
          action_label: "İncelemeye gönderildi",
          actor_id: "u-1",
          actor_name: "Ayşe Test",
          actor_is_masked: false,
          created_at: "2026-12-17T11:00:00Z",
          changes: [],
        },
      ],
    };
    const loadMore = vi.fn(async () =>
      ok<ProductHistoryPage>({
        has_more: false,
        next_before_id: null,
        entries: [
          {
            id: 19,
            action: "created",
            action_label: "Oluşturuldu",
            actor_id: "u-1",
            actor_name: "Ayşe Test",
            actor_is_masked: false,
            created_at: "2026-12-16T11:00:00Z",
            changes: [],
          },
        ],
      }),
    );

    render(<ProductChangeHistory initial_page={firstPage} load_more={loadMore} />);

    const button = screen.getByRole("button", { name: "Daha fazla" });
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText("Oluşturuldu")).toBeTruthy();
    });
    expect(loadMore).toHaveBeenCalledWith(20);
    expect(screen.queryByRole("button", { name: "Daha fazla" })).toBeNull();
    expect(screen.getByText("1 yeni işlem kaydı yüklendi.")).toBeTruthy();
  });

  it("Daha fazla hatasında role=alert ile hata gösterir ve düğmeyi açık tutar", async () => {
    const firstPage: ProductHistoryPage = {
      has_more: true,
      next_before_id: 10,
      entries: [
        {
          id: 10,
          action: "created",
          action_label: "Oluşturuldu",
          actor_id: "u-1",
          actor_name: "Ayşe Test",
          created_at: "2026-12-16T11:00:00Z",
          changes: [],
        },
      ],
    };
    const loadMore = vi.fn(async () => fail("İşlem geçmişi şu an okunamadı."));

    render(<ProductChangeHistory initial_page={firstPage} load_more={loadMore} />);

    fireEvent.click(screen.getByRole("button", { name: "Daha fazla" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe("İşlem geçmişi şu an okunamadı.");
    });
    expect(screen.getByRole("button", { name: "Daha fazla" })).toBeTruthy();
  });

  it("arşivleme satırında reason varsa düz metin olarak gösterir (T-087)", () => {
    const historyWithArchiveReason: ProductHistorySummary = {
      ...HISTORY,
      entries: [
        {
          id: 30,
          action: "archived",
          action_label: "Arşivlendi",
          actor_id: "u-2",
          actor_name: "Yankı Kılıç",
          created_at: "2026-12-15T12:00:00Z",
          changes: [],
          reason: "<b>Proje sona erdi</b> bu yüzden arşivlendi.",
        },
        ...HISTORY.entries,
      ],
    };

    render(<ProductChangeHistory history={historyWithArchiveReason} />);

    expect(screen.getByText(/<b>Proje sona erdi<\/b> bu yüzden arşivlendi\./)).toBeTruthy();
    expect(document.querySelector("b")).toBeNull();
  });

  it("actor_name null veya boş olduğunda ham id yerine 'Bilinmeyen kullanıcı' gösterir", () => {
    const page: ProductHistoryPage = {
      has_more: false,
      next_before_id: null,
      created_by: {
        actor_id: "11111111-1111-1111-1111-111111111111",
        actor_name: "",
        actor_is_masked: false,
        at: "2026-12-20T15:48:00Z",
      },
      last_edited_by: {
        actor_id: "22222222-2222-2222-2222-222222222222",
        actor_name: "   ",
        actor_is_masked: false,
        at: "2026-12-20T16:00:00Z",
      },
      entries: [
        {
          id: 90,
          action: "created",
          action_label: "Oluşturuldu",
          actor_id: "11111111-1111-1111-1111-111111111111",
          actor_name: null,
          actor_is_masked: false,
          created_at: "2026-12-20T15:48:00Z",
          changes: [],
        },
        {
          id: 91,
          action: "submitted",
          action_label: "İncelemeye gönderildi",
          actor_id: "22222222-2222-2222-2222-222222222222",
          actor_name: "   ",
          actor_is_masked: false,
          created_at: "2026-12-20T16:00:00Z",
          changes: [],
        },
      ],
    };

    render(<ProductChangeHistory initial_page={page} />);

    expect(screen.getAllByText(/Bilinmeyen kullanıcı/)).toHaveLength(4);
    expect(screen.queryByText(/11111111-1111-1111-1111-111111111111/)).toBeNull();
    expect(screen.queryByText(/22222222-2222-2222-2222-222222222222/)).toBeNull();
  });
});
