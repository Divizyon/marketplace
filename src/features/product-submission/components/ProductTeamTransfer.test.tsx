import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductTeamMember, TeamActionState } from "../team-types";
import { ProductTeamTransfer } from "./ProductTeamTransfer";

const transferProductOwnership = vi.fn<(...args: unknown[]) => Promise<TeamActionState>>();
vi.mock("../team-actions", () => ({
  transferProductOwnership: (...args: unknown[]) => transferProductOwnership(...args),
}));

// Sentetik veri.
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const OWNER = "00000000-0000-4000-8000-00000000000a";
const MEMBER = "00000000-0000-4000-8000-00000000000b";

const MEMBERS: ProductTeamMember[] = [
  {
    user_id: OWNER,
    name: "Ayşe Yılmaz",
    project_role: null,
    project_role_label: null,
    is_owner: true,
  },
  {
    user_id: MEMBER,
    name: "Can Demir",
    project_role: null,
    project_role_label: null,
    is_owner: false,
  },
];

let confirmSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  transferProductOwnership.mockReset();
  transferProductOwnership.mockResolvedValue({});
  confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  confirmSpy.mockRestore();
});

describe("ProductTeamTransfer", () => {
  it("yalnızca sahip olmayan üyeler aday olarak listelenir", () => {
    render(<ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner />);
    expect(screen.getByRole("option", { name: "Can Demir" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Ayşe Yılmaz" })).toBeNull();
  });

  it("onay penceresi yeni sahibin adını gösterir; onaylanınca devir gönderilir (AC-1.7.2-01)", async () => {
    const user = userEvent.setup();
    render(<ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Yeni Ürün Sahibi" }), MEMBER);
    await user.click(screen.getByRole("button", { name: "Sahipliği devret" }));
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("Can Demir"));
    expect(transferProductOwnership).toHaveBeenCalledTimes(1);
    const formData = transferProductOwnership.mock.calls[0][2] as FormData;
    expect(formData.get("user_id")).toBe(MEMBER);
  });

  it("onay penceresinde vazgeçilirse devir gönderilmez", async () => {
    confirmSpy.mockReturnValue(false);
    const user = userEvent.setup();
    render(<ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Yeni Ürün Sahibi" }), MEMBER);
    await user.click(screen.getByRole("button", { name: "Sahipliği devret" }));
    expect(transferProductOwnership).not.toHaveBeenCalled();
  });

  it("devir başarısız olursa hata mesajı gösterilir (AC-1.7.2-04)", async () => {
    transferProductOwnership.mockResolvedValue({ error: "Sahiplik devredilemedi." });
    const user = userEvent.setup();
    render(<ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Yeni Ürün Sahibi" }), MEMBER);
    await user.click(screen.getByRole("button", { name: "Sahipliği devret" }));
    expect(await screen.findByText("Sahiplik devredilemedi.")).toBeInTheDocument();
  });

  it("bağlantı koparsa sayfadan atılmaz, anlaşılır mesaj gösterilir (AC-1.7.2-04)", async () => {
    transferProductOwnership.mockRejectedValue(new TypeError("Failed to fetch"));
    const user = userEvent.setup();
    render(<ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Yeni Ürün Sahibi" }), MEMBER);
    await user.click(screen.getByRole("button", { name: "Sahipliği devret" }));
    expect(
      await screen.findByText("Sahiplik devredilemedi, bağlantınızı kontrol edip tekrar deneyin."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sahipliği devret" })).toBeEnabled();
  });

  it("devirden sonra sayfa yenilenince eski sahibe başarı mesajı görünür, form kalkar", async () => {
    transferProductOwnership.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    const { rerender } = render(
      <ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner />,
    );
    await user.selectOptions(screen.getByRole("combobox", { name: "Yeni Ürün Sahibi" }), MEMBER);
    await user.click(screen.getByRole("button", { name: "Sahipliği devret" }));
    rerender(<ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner={false} />);
    expect(await screen.findByRole("status")).toHaveTextContent("Sahiplik devredildi");
    expect(screen.queryByRole("button", { name: "Sahipliği devret" })).toBeNull();
  });

  it("devredilecek başka üye yoksa form yerine bilgi gösterilir", () => {
    render(<ProductTeamTransfer productId={PRODUCT_ID} members={[MEMBERS[0]]} isOwner />);
    expect(screen.queryByRole("button", { name: "Sahipliği devret" })).toBeNull();
    expect(screen.getByText(/başka bir ekip üyesi yok/)).toBeInTheDocument();
  });

  it("sahip olmayana devir bölümü çizilmez", () => {
    render(<ProductTeamTransfer productId={PRODUCT_ID} members={MEMBERS} isOwner={false} />);
    expect(screen.queryByRole("heading", { name: "Sahiplik devri" })).toBeNull();
  });
});
