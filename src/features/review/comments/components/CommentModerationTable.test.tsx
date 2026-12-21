import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { refresh, reviewProductComment } = vi.hoisted(() => ({
  refresh: vi.fn(),
  reviewProductComment: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../actions", () => ({ reviewProductComment }));

const { CommentModerationTable } = await import("./CommentModerationTable");

// Sentetik veri (repo public).
const COMMENT = {
  id: "00000000-0000-4000-8000-0000000000c1",
  productName: "Örnek Ürün",
  productSlug: "ornek-urun",
  authorName: "Ada Deneme",
  body: "Sentetik yorum metni",
  createdAt: "2026-12-18T10:00:00Z",
};

afterEach(() => vi.clearAllMocks());

describe("CommentModerationTable (T-154)", () => {
  it("Ürün, Yorum, Yazan, Tarih sütunları; ürün adı ürün sayfasına bağlanır", () => {
    render(<CommentModerationTable comments={[COMMENT]} />);
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["Ürün", "Yorum", "Yazan", "Tarih", "İşlem"]);
    expect(screen.getByRole("link", { name: "Örnek Ürün" })).toHaveAttribute(
      "href",
      "/showcase/ornek-urun",
    );
    expect(screen.getByText("Ada Deneme")).toBeInTheDocument();
  });

  it("Onayla: gerekçesiz onay kararı verir ve listeyi yeniler", async () => {
    reviewProductComment.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<CommentModerationTable comments={[COMMENT]} />);

    await user.click(screen.getByRole("button", { name: "Onayla" }));

    expect(reviewProductComment).toHaveBeenCalledWith(COMMENT.id, "approved", undefined);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("Reddet: satırda isteğe bağlı gerekçe alanı açar; kırmızı Reddet gerekçeyle karar verir", async () => {
    reviewProductComment.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<CommentModerationTable comments={[COMMENT]} />);

    await user.click(screen.getByRole("button", { name: "Reddet" }));
    expect(screen.queryByRole("button", { name: "Onayla" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Gerekçe (isteğe bağlı)"), "Konu dışı");
    await user.click(screen.getByRole("button", { name: "Reddet" }));

    expect(reviewProductComment).toHaveBeenCalledWith(COMMENT.id, "rejected", "Konu dışı");
  });

  it("Vazgeç gerekçe alanını kapatır, karar vermez", async () => {
    const user = userEvent.setup();
    render(<CommentModerationTable comments={[COMMENT]} />);

    await user.click(screen.getByRole("button", { name: "Reddet" }));
    await user.click(screen.getByRole("button", { name: "Vazgeç" }));

    expect(screen.queryByLabelText("Gerekçe (isteğe bağlı)")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Onayla" })).toBeInTheDocument();
    expect(reviewProductComment).not.toHaveBeenCalled();
  });

  it("karar reddedilirse satırda hata gösterir", async () => {
    reviewProductComment.mockResolvedValue({ ok: false, error: "Yorum onaylama yetkin yok." });
    const user = userEvent.setup();
    render(<CommentModerationTable comments={[COMMENT]} />);

    await user.click(screen.getByRole("button", { name: "Onayla" }));

    const row = screen.getByRole("row", { name: /Örnek Ürün/ });
    expect(await within(row).findByRole("alert")).toHaveTextContent("Yorum onaylama yetkin yok.");
  });
});

describe("CommentModerationTable · Diğer (CU-z8r3fee69f)", () => {
  const many = Array.from({ length: 6 }, (_, index) => ({
    ...COMMENT,
    id: `00000000-0000-4000-8000-0000000001${index}0`,
    productName: `Ürün ${index + 1}`,
  }));

  it("ilk 5 yorumu gösterir; gizlenen satır Diğer (1) ile açılır, işlemler açılınca da çalışır", async () => {
    reviewProductComment.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<CommentModerationTable comments={many} />);

    expect(screen.getAllByRole("button", { name: "Onayla" })).toHaveLength(5);
    await user.click(screen.getByRole("button", { name: "1 yorum daha göster" }));
    const approve = screen.getAllByRole("button", { name: "Onayla" });
    expect(approve).toHaveLength(6);

    await user.click(approve[5]!);
    expect(reviewProductComment).toHaveBeenCalledWith(many[5]!.id, "approved", undefined);
  });
});
