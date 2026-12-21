import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listPastProductDrafts, listManagedProducts } = vi.hoisted(() => ({
  listPastProductDrafts: vi.fn(),
  listManagedProducts: vi.fn(),
}));
vi.mock("@/lib/auth/permissions", () => ({
  PROGRAM_TEAM_REQUIRED: "yetkisiz",
  requireProgramTeam: async () => {},
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
vi.mock("../queries", () => ({ listPastProductDrafts, listManagedProducts }));
vi.mock("./ManagedProductsList", () => ({ ManagedProductsList: () => <table /> }));
vi.mock("./PastDraftsTable", () => ({ PastDraftsTable: () => <table /> }));

const { PastDraftsSection } = await import("./PastDraftsSection");

beforeEach(() => {
  vi.clearAllMocks();
  listPastProductDrafts.mockResolvedValue({ ok: true, data: [] });
  listManagedProducts.mockResolvedValue({ ok: true, data: [] });
});

describe("PastDraftsSection · arama (CU-z8r3fee69f)", () => {
  it("iki listenin araması ayrıdır: q yönettiğim ürünlere, dq taslaklara gider", async () => {
    render(
      await PastDraftsSection({ searchParams: Promise.resolve({ q: "ısparta", dq: "İzmir" }) }),
    );

    expect(listManagedProducts).toHaveBeenCalledWith("ısparta");
    expect(listPastProductDrafts).toHaveBeenCalledWith("İzmir");
    expect(screen.getByRole("searchbox", { name: "Yönettiğim ürünlerde ara" })).toHaveValue(
      "ısparta",
    );
    expect(screen.getByRole("searchbox", { name: "Taslaklarda ara" })).toHaveValue("İzmir");
    expect(screen.getByText("“ısparta” için sonuç bulunamadı.")).toBeInTheDocument();
    expect(screen.getByText("“İzmir” için sonuç bulunamadı.")).toBeInTheDocument();
    // Taslak aramasını korumak için q formunda gizli dq alanı bulunur.
    expect(document.querySelector('input[type="hidden"][name="dq"]')).toHaveValue("İzmir");
  });

  it("arama yokken boş liste mesajları değişmez", async () => {
    render(await PastDraftsSection({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/Henüz geçmiş dönem taslağı yok/)).toBeInTheDocument();
    expect(screen.getByText(/Program Ekibi yönetiminde/)).toBeInTheDocument();
  });
});
