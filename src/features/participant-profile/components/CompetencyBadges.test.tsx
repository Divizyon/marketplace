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
  { kind: "role", code: "backend", label: "Backend", product_count: 1 },
];

/** Düğmenin formundaki gizli `badge` değeri; yoksa düğme filtreyi kaldırır. */
function submittedBadge(button: HTMLElement): string | null {
  const form = button.closest("form");
  if (!form) throw new Error("form yok");
  return new FormData(form).get("badge") as string | null;
}

describe("CompetencyBadges (T-113 · AC-7.1.3-01..02, tasarımcı kararı 17 Ara)", () => {
  it("rol ve teknoloji ayrı gruplarda, sırası korunarak", () => {
    render(<CompetencyBadges user_id={USER} badges={BADGES} active={null} />);
    const section = screen.getByRole("region", { name: "Yetkinlikler" });
    const role = within(section).getByRole("group", { name: "Rol" });
    const technology = within(section).getByRole("group", { name: "Teknoloji" });
    expect(
      within(role)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Frontend×3", "Backend×1"]);
    expect(
      within(technology)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["React×2"]);
  });

  it("rozet profil adresine GET formuyla filtre gönderir; seçili değil (aria-pressed=false)", () => {
    render(<CompetencyBadges user_id={USER} badges={BADGES} active={null} />);
    const frontend = screen.getByRole("button", { name: "Frontend, 3 ürün" });
    expect(frontend).toHaveAttribute("aria-pressed", "false");
    expect(frontend.closest("form")).toHaveAttribute("action", `/participants/${USER}`);
    expect(submittedBadge(frontend)).toBe("role:frontend");
    expect(submittedBadge(screen.getByRole("button", { name: "React, 2 ürün" }))).toBe(
      "technology:react",
    );
  });

  it("tek seçim: seçili rozet aria-pressed, yeniden basınca filtre kalkar", () => {
    render(<CompetencyBadges user_id={USER} badges={BADGES} active={BADGES[0]} />);
    const selected = screen.getByRole("button", { name: "Frontend, 3 ürün" });
    expect(selected).toHaveAttribute("aria-pressed", "true");
    expect(submittedBadge(selected)).toBeNull();
    const other = screen.getByRole("button", { name: "Backend, 1 ürün" });
    expect(other).toHaveAttribute("aria-pressed", "false");
    expect(submittedBadge(other)).toBe("role:backend");
  });

  it("rozeti olmayan grup çizilmez; rozet yoksa bölüm başlığıyla birlikte çizilmez", () => {
    const { unmount } = render(
      <CompetencyBadges user_id={USER} badges={[BADGES[1]]} active={null} />,
    );
    expect(screen.queryByRole("group", { name: "Rol" })).not.toBeInTheDocument();
    unmount();
    const { container } = render(<CompetencyBadges user_id={USER} badges={[]} active={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
