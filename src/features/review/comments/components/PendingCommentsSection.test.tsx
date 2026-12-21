import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { listPendingComments } = vi.hoisted(() => ({ listPendingComments: vi.fn() }));
vi.mock("../rpc", () => ({ listPendingComments }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../actions", () => ({ reviewProductComment: vi.fn() }));

const { PendingCommentsSection } = await import("./PendingCommentsSection");

afterEach(() => vi.clearAllMocks());

describe("PendingCommentsSection (T-154)", () => {
  it("boşsa bilgi kutusu: 'Onay bekleyen yorum yok.'", async () => {
    listPendingComments.mockResolvedValue({ ok: true, data: [] });
    render(await PendingCommentsSection({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("Onay bekleyen yorum yok.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("moderate izni yoksa yetkisiz mesajı (hata kutusu), tablo yok", async () => {
    listPendingComments.mockResolvedValue({ ok: false, kind: "forbidden" });
    render(await PendingCommentsSection({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("alert")).toHaveTextContent("Yorumları onaylama yetkin yok.");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("bekleyen yorumlar tabloda listelenir", async () => {
    listPendingComments.mockResolvedValue({
      ok: true,
      data: [
        {
          id: "00000000-0000-4000-8000-0000000000c1",
          productName: "Örnek Ürün",
          productSlug: "ornek-urun",
          authorName: "Ada Deneme",
          body: "Sentetik yorum",
          createdAt: "2026-12-18T10:00:00Z",
        },
      ],
    });
    render(await PendingCommentsSection({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("table")).toHaveTextContent("Sentetik yorum");
  });

  it("sayfalama (CU-z8r3fee69f): 5'erli sayfa, sayfa sayısını aşan numara son sayfaya çekilir", async () => {
    const data = Array.from({ length: 7 }, (_, index) => ({
      id: `00000000-0000-4000-8000-0000000001${index}0`,
      productName: `Ürün ${index + 1}`,
      productSlug: null,
      authorName: "Ada",
      body: `Yorum ${index + 1}`,
      createdAt: "2026-12-18T10:00:00Z",
    }));
    listPendingComments.mockResolvedValue({ ok: true, data });
    render(await PendingCommentsSection({ searchParams: Promise.resolve({ page: "9" }) }));
    expect(screen.getAllByRole("button", { name: "Onayla" })).toHaveLength(2);
    expect(screen.getByText("Sayfa 2 / 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/review/comments",
    );
  });
});
