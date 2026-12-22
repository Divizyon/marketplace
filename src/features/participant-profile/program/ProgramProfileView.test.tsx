// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProgramProfile } from "./program-profile";
import { parseProgramTab, ProgramProfileView } from "./ProgramProfileView";

// Sentetik veri.
const PROFILE: ProgramProfile = {
  user_id: "00000000-0000-4000-8000-000000000001",
  full_name: "Ayşe Demir",
  headline: "Program koordinatörü",
  photo_url: null,
  selections: [
    { id: "s1", title: "Demo Günü", status: "draft", event_date: "2027-01-16", product_count: 12 },
  ],
  upcoming_count: 1,
  reviews: ["published", "rejected", "revision_approved", "revision_rejected"].map((action, i) => ({
    id: i,
    action,
    created_at: "2026-12-20T10:00:00Z",
    product_name: `Ürün ${i}`,
    team_name: "Uzay ekibi",
    unit: "animasyon",
  })),
  has_more_reviews: true,
  reviewed_product_count: 3,
  units: [{ unit: "yazilim", published: 17, waiting: 1 }],
  other_members: [{ user_id: "00000000-0000-4000-8000-000000000002", full_name: "Burak Koç" }],
};

describe("ProgramProfileView", () => {
  it("Seçkiler: seçki kartı, son üç inceleme ve ekibin kuyruğu", () => {
    render(<ProgramProfileView profile={PROFILE} tab="selections" />);
    const card = screen.getByRole("link", { name: /Demo Günü/ });
    expect(card).toHaveAttribute("href", "/review/selections/s1");
    expect(card).toHaveTextContent("Taslak");
    expect(card).toHaveTextContent("12 ürün");
    const recent = screen.getByRole("region", { name: "Son incelemeleri" });
    expect(within(recent).getAllByRole("listitem")).toHaveLength(3);
    expect(within(recent).getByRole("link", { name: "Tümü" })).toHaveAttribute(
      "href",
      "/profile/program?tab=reviews",
    );
    expect(screen.getByText("1 bekliyor")).toBeInTheDocument();
    const members = screen.getByRole("region", { name: "Diğer program ekibi üyeleri" });
    expect(members).toHaveTextContent("Burak Koç");
    expect(members).not.toHaveTextContent("Tümü");
  });

  it("İncelemeler: bütün satırlar ve kısaltma notu", () => {
    render(<ProgramProfileView profile={PROFILE} tab="reviews" />);
    expect(screen.getAllByText("Onaylandı")).toHaveLength(2);
    expect(screen.getAllByText("Düzeltme istendi")).toHaveLength(2);
    expect(screen.getByText("Son 4 inceleme gösteriliyor.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "İncelemeler" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("veri yoksa boş metinler görünür", () => {
    render(
      <ProgramProfileView
        profile={{
          ...PROFILE,
          selections: [],
          reviews: [],
          reviewed_product_count: 0,
          has_more_reviews: false,
          upcoming_count: 0,
          other_members: [],
        }}
        tab="selections"
      />,
    );
    expect(screen.getByText("Henüz hazırlanmış seçki yok.")).toBeInTheDocument();
    expect(screen.getByText("Henüz inceleme yok.")).toBeInTheDocument();
    expect(screen.queryByText("Diğer program ekibi üyeleri")).toBeNull();
  });

  it("beşten fazla üye Tümü'nün altında kalır", () => {
    const other_members = Array.from({ length: 7 }, (_, i) => ({
      user_id: `00000000-0000-4000-8000-00000000001${i}`,
      full_name: `Üye ${i}`,
    }));
    render(<ProgramProfileView profile={{ ...PROFILE, other_members }} tab="selections" />);
    const more = screen.getByText("Tümü (7)").closest("details")!;
    expect(more).not.toHaveAttribute("open");
    expect(more.querySelectorAll("li")).toHaveLength(2);
  });

  it("Etkinlikler: seçkiler eskiden yeniye sıralanır", () => {
    const [first] = PROFILE.selections;
    const selections = [first, { ...first, id: "s0", title: "Bahar", event_date: "2026-05-22" }];
    render(<ProgramProfileView profile={{ ...PROFILE, selections }} tab="events" />);
    const list = screen.getByRole("region", { name: "Etkinlikleri" });
    expect(
      within(list)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual(["Bahar", "Demo Günü"]);
  });

  it("bilinmeyen sekme Seçkiler'i açar", () => {
    expect(parseProgramTab("reviews")).toBe("reviews");
    expect(parseProgramTab("events")).toBe("events");
    expect(parseProgramTab("x")).toBe("selections");
    expect(parseProgramTab(undefined)).toBe("selections");
  });
});
