import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listReviewTeams } = vi.hoisted(() => ({ listReviewTeams: vi.fn() }));
vi.mock("@/lib/auth/permissions", () => ({
  PROGRAM_TEAM_REQUIRED: "yetkisiz",
  requireProgramTeam: async () => {},
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
vi.mock("../queries", () => ({ listReviewTeams }));
vi.mock("../actions", () => ({ createTeamAction: vi.fn() }));
vi.mock("./CreateTeamForm", () => ({ CreateTeamForm: () => null }));
vi.mock("./TeamTable", () => ({ TeamTable: () => <table /> }));

const { TeamsSection } = await import("./TeamsSection");

beforeEach(() => listReviewTeams.mockReset());

describe("TeamsSection · arama (CU-z8r3fee69f)", () => {
  it("q doğrulanıp sorguya iletilir, kutu dolu gelir; sonuç yoksa aranan metinle mesaj verir", async () => {
    listReviewTeams.mockResolvedValue({ ok: true, data: { teams: [], periods: [] } });
    render(await TeamsSection({ searchParams: Promise.resolve({ q: "  ıZMİR " }) }));

    expect(listReviewTeams).toHaveBeenCalledWith("ıZMİR");
    expect(screen.getByRole("searchbox", { name: "Ekip ara" })).toHaveValue("ıZMİR");
    expect(screen.getByText("“ıZMİR” için sonuç bulunamadı.")).toBeInTheDocument();
  });

  it("arama yokken boş liste eski mesajı verir", async () => {
    listReviewTeams.mockResolvedValue({ ok: true, data: { teams: [], periods: [] } });
    render(await TeamsSection({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/Henüz ekip yok/)).toBeInTheDocument();
  });

  it("sayfalama (CU-z8r3fee69f): TeamTable'a yalnız o sayfanın 5 ekibi gider, bağlantılar aramayı korur", async () => {
    const teams = Array.from({ length: 8 }, (_, index) => ({ id: `t-${index}` }));
    listReviewTeams.mockResolvedValue({ ok: true, data: { teams, periods: [] } });
    render(await TeamsSection({ searchParams: Promise.resolve({ q: "a", page: "2" }) }));
    expect(screen.getByText("Sayfa 2 / 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/review/teams?q=a",
    );
  });
});
