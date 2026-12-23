import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { changeTeamMemberRole } from "../team-actions";
import type { ProductTeamView } from "../team-types";
import { ProductTeam } from "./ProductTeam";

// Action'lar sunucu modülüdür; bileşen testinde yalnızca görünürlük denetlenir.
vi.mock("../team-actions", () => ({
  addTeamMember: vi.fn(async () => ({})),
  changeTeamMemberRole: vi.fn(async () => ({})),
  removeTeamMember: vi.fn(async () => ({})),
  leaveTeam: vi.fn(async () => ({})),
  transferProductOwnership: vi.fn(async () => ({})),
}));

// Sentetik veri.
const OWNER = "00000000-0000-4000-8000-00000000000a";
const MEMBER = "00000000-0000-4000-8000-00000000000b";
const INACTIVE = "00000000-0000-4000-8000-00000000000c";

function team(isOwner: boolean): ProductTeamView {
  return {
    product: { id: "00000000-0000-4000-8000-000000000001", name: "Örnek Ürün" },
    members: [
      {
        user_id: OWNER,
        name: "Ayşe Yılmaz",
        project_role: "role_a",
        project_role_label: "Rol A",
        is_owner: true,
      },
      {
        user_id: MEMBER,
        name: "Can Demir",
        project_role: "role_b",
        project_role_label: "Rol B",
        is_owner: false,
      },
      {
        user_id: INACTIVE,
        name: null,
        project_role: null,
        project_role_label: null,
        is_owner: false,
      },
    ],
    roles: [
      { value: "role_a", label: "Rol A" },
      { value: "role_b", label: "Rol B" },
    ],
    candidates: [{ value: "00000000-0000-4000-8000-00000000000d", label: "Deniz Kaya" }],
    viewer: { isOwner },
  };
}

describe("ProductTeam", () => {
  it("üyeleri rolleriyle listeler, Ürün Sahibi rozetlidir", () => {
    render(<ProductTeam team={team(true)} />);
    const owner = screen.getByRole("listitem", { name: "Ayşe Yılmaz" });
    expect(within(owner).getByText("Ürün Sahibi")).toBeInTheDocument();
    const member = screen.getByRole("listitem", { name: "Can Demir" });
    expect(within(member).getByRole("combobox", { name: "Proje rolü" })).toHaveValue("role_b");
    // T-197: kimliği bilinen üyede robot avatar.
    expect(member.querySelector('svg[viewBox="0 0 100 100"]')).toBeInTheDocument();
  });

  it("aktif listede olmayan üye 'Ekip üyesi' olarak görünür", () => {
    render(<ProductTeam team={team(false)} />);
    expect(screen.getByRole("listitem", { name: "Ekip üyesi" })).toBeInTheDocument();
  });

  it("Ürün Sahibi: ekleme formu var, Ürün Sahibi dışındakilerde 'Ekipten çıkar' var (AC-1.3.1-01)", () => {
    render(<ProductTeam team={team(true)} />);
    expect(screen.getByRole("heading", { name: "Üye ekle" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Deniz Kaya" })).toBeInTheDocument();
    const owner = screen.getByRole("listitem", { name: "Ayşe Yılmaz" });
    expect(within(owner).queryByRole("button", { name: "Ekipten çıkar" })).toBeNull();
    const member = screen.getByRole("listitem", { name: "Can Demir" });
    expect(within(member).getByRole("button", { name: "Ekipten çıkar" })).toBeInTheDocument();
  });

  it("Ürün Sahibi ayrılamaz; devir bölümüne yönlendirilir (AC-1.7.1-04 · AC-1.7.2-01)", () => {
    render(<ProductTeam team={team(true)} />);
    expect(screen.queryByRole("button", { name: "Ekipten ayrıl" })).toBeNull();
    const link = screen.getByRole("link", { name: /sahipliği ekipten başka birine/ });
    expect(link).toHaveAttribute("href", "#sahiplik-devri");
    expect(
      screen.getByRole("heading", { name: "Sahiplik devri" }).closest("section"),
    ).toHaveAttribute("id", "sahiplik-devri");
  });

  it("üye sahiplik devri bölümünü görmez", () => {
    render(<ProductTeam team={team(false)} />);
    expect(screen.queryByRole("heading", { name: "Sahiplik devri" })).toBeNull();
  });

  it("üye: ekleme ve çıkarma yok, rol güncelleme ve 'Ekipten ayrıl' var (AC-1.3.1-03)", () => {
    render(<ProductTeam team={team(false)} />);
    expect(screen.queryByRole("heading", { name: "Üye ekle" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ekipten çıkar" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Rolü kaydet" })).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Ekipten ayrıl" })).toBeInTheDocument();
  });

  it("harici profil bağlantısı alanı yoktur (AC-1.3.1-02)", () => {
    render(<ProductTeam team={team(true)} />);
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

it.each(["network", "server"] as const)(
  "rol kaydı %s hatasında sayfayı açık tutar ve kayıtlı rolü gösterir",
  async (failure) => {
    if (failure === "network") {
      vi.mocked(changeTeamMemberRole).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    } else {
      vi.mocked(changeTeamMemberRole).mockResolvedValueOnce({
        error: "Rol şu an güncellenemedi. Lütfen tekrar deneyin.",
      });
    }
    render(<ProductTeam team={team(false)} />);
    const row = within(screen.getByRole("listitem", { name: "Can Demir" }));
    const role = row.getByRole("combobox", { name: "Proje rolü" });
    fireEvent.change(role, { target: { value: "role_a" } });
    fireEvent.click(row.getByRole("button", { name: "Rolü kaydet" }));

    expect(await row.findByRole("alert")).toHaveTextContent("Rol şu an güncellenemedi.");
    expect(role).toHaveValue("role_b");
    expect(row.queryByText("Rol kaydedildi.")).not.toBeInTheDocument();
  },
);
