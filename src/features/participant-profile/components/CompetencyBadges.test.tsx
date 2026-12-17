// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CompetencyBadge } from "../competencies";
import { CompetencyBadges } from "./CompetencyBadges";

// Sentetik veri.
const USER = "00000000-0000-4000-8000-000000000001";
const BADGES: CompetencyBadge[] = [
  { kind: "role", code: "frontend", label: "Frontend", product_count: 3 },
  { kind: "technology", code: "react", label: "React", product_count: 2 },
];

describe("CompetencyBadges (T-113 · AC-7.1.3-01..02)", () => {
  it("rozetleri 'Ad ×N' olarak, filtre bağlantısıyla gösterir", () => {
    render(<CompetencyBadges user_id={USER} badges={BADGES} active={null} />);
    const section = screen.getByRole("region", { name: "Yetkinlikler" });
    const links = within(section).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Frontend ×3", "React ×2"]);
    expect(links[0]).toHaveAttribute("href", `/participants/${USER}?badge=role:frontend`);
    expect(links[1]).toHaveAttribute("href", `/participants/${USER}?badge=technology:react`);
    expect(links[0]).not.toHaveAttribute("aria-current");
  });

  it("seçili rozet işaretlidir ve filtreyi kaldıran adrese gider", () => {
    render(<CompetencyBadges user_id={USER} badges={BADGES} active={BADGES[0]} />);
    const selected = screen.getByRole("link", { name: /Frontend: 3 ürün, filtreyi kaldır/ });
    expect(selected).toHaveAttribute("aria-current", "true");
    expect(selected).toHaveAttribute("href", `/participants/${USER}`);
  });

  it("rozet yoksa bölüm başlığıyla birlikte çizilmez", () => {
    const { container } = render(<CompetencyBadges user_id={USER} badges={[]} active={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
