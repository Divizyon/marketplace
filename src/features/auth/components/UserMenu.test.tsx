// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const { canViewProgramPanel } = vi.hoisted(() => ({ canViewProgramPanel: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ has: () => false }) }));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: async () => ({ id: USER_ID }) }));
vi.mock("../queries", () => ({ getAccount: async () => ({ name: "Ayşe Kaya", photo_url: null }) }));
vi.mock("../actions", () => ({ signOut: vi.fn() }));
vi.mock("@/shared/ui/ThemeSwitcher", () => ({ ThemeCycle: () => null }));

import { UserMenu } from "./UserMenu";

async function profile_link(program_team: boolean, open: boolean) {
  canViewProgramPanel.mockResolvedValue(program_team);
  render(await UserMenu({ variant: "sheet", hasPublicProfile: async () => open }));
  return screen.getByRole("link", { name: "Profilim" });
}

describe("Hesap menüsünde Profilim", () => {
  it("Program Ekibi'nde ürün olmadan da kendi sayfasını açar", async () => {
    expect(await profile_link(true, false)).toHaveAttribute("href", "/profile/program");
  });

  it("katılımcıda herkese açık profili açar", async () => {
    expect(await profile_link(false, true)).toHaveAttribute("href", `/participants/${USER_ID}`);
  });

  it("ürünü olmayan katılımcıda pasiftir", async () => {
    expect(await profile_link(false, false)).toHaveAttribute("aria-disabled", "true");
  });
});
