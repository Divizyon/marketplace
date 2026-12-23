import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { isProductMember, isProgramTeam } = vi.hoisted(() => ({
  isProductMember: vi.fn(),
  isProgramTeam: vi.fn(),
}));

vi.mock("@/lib/auth/permissions", () => ({ isProductMember, isProgramTeam }));
vi.mock("../queries", () => {
  const empty = async () => ({ ok: true, data: [] });
  return {
    getProductLabels: async () => ({ category: null, platforms: [], partner: null }),
    getPublicProductTeam: async () => null,
    getPublicSprintName: async () => null,
    listPublicCoverUrls: async () => ({ ok: true, data: new Map() }),
    listPublicLogoUrls: async () => ({ ok: true, data: new Map() }),
    listPublicGallery: empty,
    listPublicProductLinks: empty,
    listPublicProductMembers: empty,
    listPublicProductTechnologies: empty,
  };
});
vi.mock("../likes", () => ({ getLikeState: async () => ({ likes: 3, liked: false }) }));
vi.mock("../views", () => ({ listProductViews: async () => new Map() }));
vi.mock("../periods", () => ({ listProductPeriods: async () => ({ ok: true, data: new Map() }) }));
vi.mock("@/shared/product-detail/MarkdownDescription", () => ({ MarkdownDescription: () => null }));
vi.mock("@/shared/product-detail/ProductDetail", () => ({
  ProductDetail: ({
    actions,
    comments,
    likes,
  }: {
    actions?: ReactNode;
    comments?: ReactNode;
    likes?: number;
  }) => (
    <div>
      <p>Beğeni sayısı: {likes ?? "yok"}</p>
      {actions}
      {comments}
    </div>
  ),
}));
vi.mock("./LikeButton", () => ({ LikeButton: () => <button>Beğen</button> }));
vi.mock("./SaveButton", () => ({ SaveButton: () => null, RecordVisit: () => null }));
vi.mock("./CopyLinkButton", () => ({ CopyLinkButton: () => null }));
vi.mock("./ProductComments", () => ({
  ProductComments: ({ canModerate }: { canModerate?: boolean }) => (
    <p>{canModerate ? "Yorumlar: moderasyon" : "Yorumlar: okuma"}</p>
  ),
}));

const { ShowcaseProductDetail } = await import("./ShowcaseProductDetail");
type Props = Parameters<typeof ShowcaseProductDetail>[0];

// Sentetik veri (repo public).
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

async function show(signedIn: boolean, isArchived = false) {
  const product = {
    name: "Örnek Ürün",
    summary: "Özet",
    category: "",
    description: "",
    isArchived,
  } as unknown as Props["product"];
  render(
    await ShowcaseProductDetail({
      productId: PRODUCT_ID,
      slug: "ornek-urun",
      product,
      platforms: [],
      partnerId: null,
      videoUrl: null,
      supportEmail: null,
      signedIn,
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  isProductMember.mockResolvedValue(false);
  isProgramTeam.mockResolvedValue(false);
});

describe("ShowcaseProductDetail · görüntüleyene göre düğmeler (PO geri bildirimi)", () => {
  it("ürün ekibi üyesi Beğen'i görmez, sayı görünür", async () => {
    isProductMember.mockResolvedValue(true);
    await show(true);
    expect(screen.queryByRole("button", { name: "Beğen" })).not.toBeInTheDocument();
    expect(screen.getByText("Beğeni sayısı: 3")).toBeInTheDocument();
    expect(isProductMember).toHaveBeenCalledWith(PRODUCT_ID);
  });

  it("üye olmayan girişli kişi Beğen'i görür", async () => {
    await show(true);
    expect(screen.getByRole("button", { name: "Beğen" })).toBeInTheDocument();
    expect(screen.getByText("Yorumlar: okuma")).toBeInTheDocument();
  });

  it("girişsiz: üyelik ve rol okunmaz, Beğen görünür", async () => {
    await show(false);
    expect(screen.getByRole("button", { name: "Beğen" })).toBeInTheDocument();
    expect(isProductMember).not.toHaveBeenCalled();
    expect(isProgramTeam).not.toHaveBeenCalled();
  });

  it("Program Ekibi yorumlarda moderasyon görür", async () => {
    isProgramTeam.mockResolvedValue(true);
    await show(true);
    expect(screen.getByText("Yorumlar: moderasyon")).toBeInTheDocument();
  });

  it("okuma hataları sayfayı düşürmez: Beğen görünür, Kaldır çizilmez", async () => {
    isProductMember.mockRejectedValue(new Error("db"));
    isProgramTeam.mockRejectedValue(new Error("db"));
    await show(true);
    expect(screen.getByRole("button", { name: "Beğen" })).toBeInTheDocument();
    expect(screen.getByText("Yorumlar: okuma")).toBeInTheDocument();
  });

  it("arşivlenmiş üründe üyelik ve rol okunmaz", async () => {
    await show(true, true);
    expect(isProductMember).not.toHaveBeenCalled();
    expect(isProgramTeam).not.toHaveBeenCalled();
  });
});
