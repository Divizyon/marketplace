// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const { canViewProgramPanel, getProfileSettings } = vi.hoisted(() => ({
  canViewProgramPanel: vi.fn(),
  getProfileSettings: vi.fn(),
}));
vi.mock("@/lib/auth/permissions", () => ({ canViewProgramPanel }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: USER_ID }) }));
vi.mock("../queries", () => ({ getProfileSettings }));
vi.mock("../contact/queries", () => ({
  getContactInbox: async () => ({ ok: false, error: "Okunamadı" }),
}));
vi.mock("../actions", () => ({
  setFeaturedProductsAction: vi.fn(),
  setProfileAboutAction: vi.fn(),
  setProfileSectionAction: vi.fn(),
}));
vi.mock("../contact/actions", () => ({
  blockContactSenderAction: vi.fn(),
  setContactRequestsEnabledAction: vi.fn(),
  unblockContactSenderAction: vi.fn(),
}));
vi.mock("../contact/components/ContactInboxSection", () => ({ ContactInboxSection: () => null }));
vi.mock("../contact/components/ContactSettingsForm", () => ({ ContactSettingsForm: () => null }));
vi.mock("./FeaturedProductsForm", () => ({ FeaturedProductsForm: () => null }));
vi.mock("./ProfileAboutForm", () => ({ ProfileAboutForm: () => null }));
vi.mock("./ProfileSectionsForm", () => ({ ProfileSectionsForm: () => null }));

import { ProfileVisibilitySection } from "./ProfileVisibilitySection";

async function show(program_team: boolean, has_public_profile: boolean) {
  canViewProgramPanel.mockResolvedValue(program_team);
  getProfileSettings.mockResolvedValue({
    ok: true,
    data: { has_public_profile, about: {}, privacy: { sections: {} }, featured: {} },
  });
  render(await ProfileVisibilitySection());
  return screen.queryByRole("link", { name: "Profilimi gör" });
}

describe("Profilimi gör", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([true, false])(
    "Program Ekibi'nde kendi sayfasını açar (açık profil: %s)",
    async (open) => {
      expect(await show(true, open)).toHaveAttribute("href", "/profile/program");
    },
  );

  it("katılımcıda herkese açık profili açar", async () => {
    expect(await show(false, true)).toHaveAttribute("href", `/participants/${USER_ID}`);
  });

  it("açık profili olmayan katılımcıda görünmez", async () => {
    expect(await show(false, false)).toBeNull();
  });
});
