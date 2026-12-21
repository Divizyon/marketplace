import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewQueueItem } from "../queue-types";
import { ReviewQueueSection } from "./ReviewQueueSection";

const requireProgramTeam = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  requireProgramTeam: () => requireProgramTeam(),
}));

const listReviewQueue = vi.fn();
vi.mock("../queue-queries", () => ({
  listReviewQueue: (filter: unknown) => listReviewQueue(filter),
}));

const unstableRethrow = vi.fn();
vi.mock("next/navigation", () => ({
  unstable_rethrow: (error: unknown) => unstableRethrow(error),
}));

const sampleItem: ReviewQueueItem = {
  key: "product:00000000-0000-4000-8000-000000000001",
  kind: "new_submission",
  productId: "00000000-0000-4000-8000-000000000001",
  revisionId: null,
  name: "Örnek Ürün",
  ownerUserId: "00000000-0000-4000-8000-000000000101",
  ownerName: "Ada Kaya",
  submittedAt: "2026-12-03T10:00:00Z",
  maturity: "beta",
  sourceCode: "program",
  sourceLabel: "Program",
  sprintId: null,
  sprintLabel: null,
  productStatus: "pending_review",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ReviewQueueSection", () => {
  it("AC-01: Program Ekibi değilse erişim hatası gösterir ve kuyruğu sorgulamaz", async () => {
    requireProgramTeam.mockRejectedValue(new Error("yetkisiz"));

    const element = await ReviewQueueSection({ searchParams: Promise.resolve({}) });
    render(element);

    expect(requireProgramTeam).toHaveBeenCalledOnce();
    expect(listReviewQueue).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Program Ekibi");
  });

  it("AC-01: Next.js yönlendirme hatasını yutmaz, unstable_rethrow ile yeniden fırlatır", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    requireProgramTeam.mockRejectedValue(redirectError);
    unstableRethrow.mockImplementation((err: unknown) => {
      throw err;
    });

    await expect(ReviewQueueSection({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(listReviewQueue).not.toHaveBeenCalled();
  });

  it("AC-02: Kuyruk boşsa boş durum mesajı gösterir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: [], sources: [], owners: [], sprints: [], filter: {} },
    });

    const element = await ReviewQueueSection({ searchParams: Promise.resolve({}) });
    render(element);

    expect(screen.getByText("İnceleme bekleyen başvuru yok.")).toBeInTheDocument();
  });

  it("AC-02 / AC-04: Filtre varken sonuç boşsa filtreye özel boş mesaj gösterir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: [], sources: [], owners: [], sprints: [], filter: { status: "revision" } },
    });

    const element = await ReviewQueueSection({
      searchParams: Promise.resolve({ status: "revision" }),
    });
    render(element);

    expect(listReviewQueue).toHaveBeenCalledWith({ status: "revision" });
    expect(screen.getByText("Seçilen filtrelere uyan başvuru bulunamadı.")).toBeInTheDocument();
  });

  it("AC-04: owner adres parametresini doğrulayıp sorguya iletir, geçersizini yok sayar", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: [], sources: [], owners: [], sprints: [], filter: {} },
    });

    await ReviewQueueSection({
      searchParams: Promise.resolve({ owner: "00000000-0000-4000-8000-000000000101" }),
    });
    expect(listReviewQueue).toHaveBeenLastCalledWith({
      owner: "00000000-0000-4000-8000-000000000101",
    });

    await ReviewQueueSection({ searchParams: Promise.resolve({ owner: "gecersiz" }) });
    expect(listReviewQueue).toHaveBeenLastCalledWith({});
  });

  it("TS-F2.1-008: sprint parametresini sorguya iletir; formu uygulanan filtreyle gösterir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: [], sources: [], owners: [], sprints: [], filter: {} },
    });

    const element = await ReviewQueueSection({ searchParams: Promise.resolve({ sprint: "99" }) });
    render(element);

    expect(listReviewQueue).toHaveBeenCalledWith({ sprint: 99 });
    // Listede olmayan sprint yok sayıldı: filtre boş, Temizle yok, genel boş mesaj
    expect(screen.getByLabelText("Sprint")).toHaveValue("");
    expect(screen.queryByRole("link", { name: "Temizle" })).not.toBeInTheDocument();
    expect(screen.getByText("İnceleme bekleyen başvuru yok.")).toBeInTheDocument();
  });

  it("sprint filtresiyle sonuç boşsa filtreye özel boş mesaj gösterir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    const sprint = {
      id: 4,
      name: "Sprint 4",
      iteration_name: "İterasyon 4",
      starts_on: "2026-12-07",
      ends_on: "2026-12-13",
      label: "Sprint 4",
    };
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: [], sources: [], owners: [], sprints: [sprint], filter: { sprint: 4 } },
    });

    const element = await ReviewQueueSection({ searchParams: Promise.resolve({ sprint: "4" }) });
    render(element);

    expect(screen.getByLabelText("Sprint")).toHaveValue("4");
    expect(screen.getByText("Seçilen filtrelere uyan başvuru bulunamadı.")).toBeInTheDocument();
  });

  it("sorgu hatasında hata mesajı gösterir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listReviewQueue.mockResolvedValue({
      ok: false,
      error: "İnceleme kuyruğu şu an yüklenemiyor.",
    });

    const element = await ReviewQueueSection({ searchParams: Promise.resolve({}) });
    render(element);

    expect(screen.getByRole("alert")).toHaveTextContent("İnceleme kuyruğu şu an yüklenemiyor.");
  });

  it("yetkili kullanıcıya filtreleri ve kuyruk tablosunu gösterir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: {
        items: [sampleItem],
        sources: [{ code: "program", label: "Program" }],
        owners: [{ userId: "00000000-0000-4000-8000-000000000101", label: "Ada Kaya" }],
        sprints: [],
        filter: {},
      },
    });

    const element = await ReviewQueueSection({ searchParams: Promise.resolve({}) });
    render(element);

    expect(screen.getByRole("form", { name: "İnceleme kuyruğu filtreleri" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Ada Kaya" })).toHaveValue(
      "00000000-0000-4000-8000-000000000101",
    );
    expect(screen.getByRole("link", { name: "Örnek Ürün" })).toHaveAttribute(
      "href",
      "/review/00000000-0000-4000-8000-000000000001",
    );
  });

  it("arama (CU-z8r3fee69f): q doğrulanıp sorguya gider, sonuç yoksa aranan metinle mesaj verir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: [], sources: [], owners: [], sprints: [], filter: { q: "ıstanbul" } },
    });

    render(await ReviewQueueSection({ searchParams: Promise.resolve({ q: "  ıstanbul " }) }));

    expect(listReviewQueue).toHaveBeenLastCalledWith({ q: "ıstanbul" });
    expect(screen.getByText("“ıstanbul” için sonuç bulunamadı.")).toBeInTheDocument();
  });

  it("sayfalama (CU-z8r3fee69f): 5'erli sayfa gösterir, bağlantılar filtreyi korur, geçersiz sayfa 1 olur", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    const many = Array.from({ length: 12 }, (_, index) => ({
      ...sampleItem,
      key: `product:${index}`,
      name: `Başvuru ${index + 1}`,
    }));
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: many, sources: [], owners: [], sprints: [], filter: { q: "ürün" } },
    });

    render(await ReviewQueueSection({ searchParams: Promise.resolve({ q: "ürün", page: "2" }) }));
    expect(screen.getAllByRole("link", { name: /^Başvuru/ })).toHaveLength(5);
    expect(screen.getByRole("link", { name: "Başvuru 6" })).toBeInTheDocument();
    expect(screen.getByText("Sayfa 2 / 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/review?q=%C3%BCr%C3%BCn&page=3",
    );
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/review?q=%C3%BCr%C3%BCn",
    );
  });

  it("sayfa sayısını aşan sayfa son sayfaya çekilir", async () => {
    requireProgramTeam.mockResolvedValue(undefined);
    const many = Array.from({ length: 7 }, (_, index) => ({
      ...sampleItem,
      key: `product:${index}`,
      name: `Başvuru ${index + 1}`,
    }));
    listReviewQueue.mockResolvedValue({
      ok: true,
      data: { items: many, sources: [], owners: [], sprints: [], filter: {} },
    });
    render(await ReviewQueueSection({ searchParams: Promise.resolve({ page: "99" }) }));
    expect(screen.getAllByRole("link", { name: /^Başvuru/ })).toHaveLength(2);
    expect(screen.getByText("Sayfa 2 / 2")).toBeInTheDocument();
  });
});
