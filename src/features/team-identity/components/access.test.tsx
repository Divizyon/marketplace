// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TeamIdentity } from "../types";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
vi.mock("../actions", () => ({ save_team_identity: vi.fn(), remove_team_content: vi.fn() }));
const list_team_activity = vi.fn<(team_id: string) => Promise<object>>(async () => ({
  ok: true,
  data: [],
}));
vi.mock("../queries", () => ({ list_team_activity: (id: string) => list_team_activity(id) }));
const can_edit = vi.fn();
const can_decide = vi.fn();
vi.mock("@/lib/auth/permissions", () => ({
  can_edit_team_identity: () => can_edit(),
  canDecideMarketplaceProducts: () => can_decide(),
}));
const getSessionUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSessionUser: () => getSessionUser() }));

const { TeamEditLink } = await import("./TeamEditLink");
const { TeamIdentityPanel } = await import("./TeamIdentityPanel");

const team: TeamIdentity = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Çınar Ekibi",
  is_active: true,
  public_slug: null,
  logo: null,
  cover: null,
  story: "Ekip metni",
  updated_at: "v1",
};

async function html(node: React.ReactNode) {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getSessionUser.mockResolvedValue({ id: "kisi-1" });
});

describe("TeamIdentityPanel erişimi (AC-7.3.2-01, 04)", () => {
  it("düzenleyebilen kişi formu görür", async () => {
    can_edit.mockResolvedValue(true);
    const page = await html(<TeamIdentityPanel team={team} />);
    expect(page).toContain("Kaydet");
    expect(page).not.toContain("İçerik kaldır");
  });

  it("Program Ekibi aktif ekipte düzenlemez, kaldırır", async () => {
    can_edit.mockResolvedValue(false);
    can_decide.mockResolvedValue(true);
    const page = await html(<TeamIdentityPanel team={team} />);
    expect(page).toContain("İçerik kaldır");
    expect(page).not.toContain('<textarea id="team-story"');
  });

  it("ekipten olmayan kişi ne içeriği ne geçmişi görür", async () => {
    can_edit.mockResolvedValue(false);
    can_decide.mockResolvedValue(false);
    const page = await html(<TeamIdentityPanel team={team} />);
    expect(page).toContain('role="alert"');
    expect(page).not.toContain("Ekip metni");
    expect(list_team_activity).not.toHaveBeenCalled();
  });
});

describe("TeamEditLink", () => {
  it("ziyaretçi için yetki sorgusu yapılmaz, bağlantı çizilmez", async () => {
    getSessionUser.mockResolvedValue(null);
    expect(await html(<TeamEditLink team_id={team.id} />)).toBe("");
    expect(can_edit).not.toHaveBeenCalled();
  });

  it("yetki okunamazsa halka açık sayfa bozulmaz", async () => {
    can_edit.mockRejectedValue(new Error("bağlantı yok"));
    expect(await html(<TeamEditLink team_id={team.id} />)).toBe("");
  });

  it("yetkiliye düzenleme bağlantısı verir", async () => {
    can_edit.mockResolvedValue(true);
    expect(await html(<TeamEditLink team_id={team.id} />)).toContain(`/products/teams/${team.id}`);
  });
});
