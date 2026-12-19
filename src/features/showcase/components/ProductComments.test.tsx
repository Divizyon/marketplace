import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { listProductComments } = vi.hoisted(() => ({ listProductComments: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("../comments", () => ({ listProductComments }));
vi.mock("../comment-actions", () => ({
  submitProductComment: vi.fn(),
  deleteOwnProductComment: vi.fn(),
  removeApprovedComment: vi.fn(),
}));

const { ProductComments } = await import("./ProductComments");
type OwnComment = import("../comments").OwnComment;

// Sentetik veri (repo public, gerçek kişi verisi yok).
const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const APPROVED = [
  {
    id: "c-new",
    body: "Onaylı yeni yorum",
    createdAt: "2026-12-17T10:00:00Z",
    authorName: "Ada Deneme",
  },
  {
    id: "c-old",
    body: "Onaylı eski yorum",
    createdAt: "2026-12-15T10:00:00Z",
    authorName: "Divizyon katılımcısı",
  },
];
const OWN = [
  {
    id: "c-pending",
    body: "Bekleyen yorumum",
    createdAt: "2026-12-18T10:00:00Z",
    status: "pending" as const,
    rejectReason: null,
  },
  {
    id: "c-rejected",
    body: "Reddedilen yorumum",
    createdAt: "2026-12-16T10:00:00Z",
    status: "rejected" as const,
    rejectReason: "Ürünle ilgili değil",
  },
];

async function show(
  signedIn: boolean,
  own: readonly OwnComment[] = signedIn ? OWN : [],
  canModerate?: boolean,
) {
  listProductComments.mockResolvedValue({ ok: true, data: { approved: APPROVED, own } });
  render(
    await ProductComments({ productId: PRODUCT_ID, slug: "ornek-urun", signedIn, canModerate }),
  );
  return screen.getByRole("region", { name: "Yorumlar" });
}

const items = (section: HTMLElement) =>
  within(within(section).getByRole("list", { name: "Yorumlar" })).getAllByRole("listitem");

afterEach(() => vi.clearAllMocks());

describe("ProductComments (T-154)", () => {
  it("girişsiz: form yok, giriş bağlantılı bilgi kutusu; yalnız onaylılar en yeni üstte", async () => {
    const section = await show(false);

    expect(within(section).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(section).getByText(/Yorum yazmak için/)).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "giriş yap" })).toHaveAttribute(
      "href",
      "/login?next=%2Fshowcase%2Fornek-urun",
    );
    const rows = items(section);
    expect(rows.map((row) => row.dataset.commentId)).toEqual(["c-new", "c-old"]);
    expect(rows[1]).toHaveTextContent("Divizyon katılımcısı");
    expect(within(section).queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
    expect(listProductComments).toHaveBeenCalledWith(PRODUCT_ID, false);
  });

  it("yazan: bekleyen en üstte 'Onay bekliyor', reddedilen 'Yayımlanmadı' + gerekçe; ikisinde de Sil", async () => {
    const section = await show(true);

    expect(within(section).getByLabelText("Yorumun")).toBeInTheDocument();
    expect(
      within(section).getByText(/Program Ekibi onayından sonra yayımlanır\. 0\/1000/),
    ).toBeVisible();

    const [pending, rejected, ...approved] = items(section);
    expect(pending).toHaveTextContent("Sen");
    expect(within(pending).getByText("Onay bekliyor").className).toMatch(/accent/);
    expect(pending).toHaveTextContent("yalnız sen görüyorsun");
    expect(within(pending).getByRole("button", { name: "Sil" })).toBeInTheDocument();

    expect(within(rejected).getByText("Yayımlanmadı").className).toMatch(/danger/);
    expect(rejected).toHaveTextContent("Gerekçe: Ürünle ilgili değil");
    expect(within(rejected).getByRole("button", { name: "Sil" })).toBeInTheDocument();

    expect(approved.map((row) => row.dataset.commentId)).toEqual(["c-new", "c-old"]);
    expect(within(approved[0]).queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
  });

  it("başka bir girişli kişi: başkasının bekleyen ve reddedilen yorumunu görmez, Sil yok", async () => {
    const section = await show(true, []);

    expect(within(section).getByLabelText("Yorumun")).toBeInTheDocument();
    expect(within(section).queryByText("Onay bekliyor")).not.toBeInTheDocument();
    expect(within(section).queryByText("Yayımlanmadı")).not.toBeInTheDocument();
    expect(within(section).queryByText(/Gerekçe/)).not.toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
  });

  it("yazanın onaylanmış kendi yorumunda da Sil vardır", async () => {
    const section = await show(true, [{ ...OWN[0], id: "c-new", status: "approved" as const }]);
    const [mine, other] = items(section);
    expect(mine.dataset.commentId).toBe("c-new");
    expect(within(mine).getByRole("button", { name: "Sil" })).toBeInTheDocument();
    expect(within(other).queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
  });

  it("Program Ekibi: onaylı her yorumda Kaldır; bekleyen ve reddedilende yok", async () => {
    const section = await show(true, OWN, true);
    const [pending, rejected, ...approved] = items(section);

    expect(within(pending).queryByRole("button", { name: "Kaldır" })).not.toBeInTheDocument();
    expect(within(rejected).queryByRole("button", { name: "Kaldır" })).not.toBeInTheDocument();
    for (const row of approved) {
      expect(within(row).getByRole("button", { name: "Kaldır" })).toBeInTheDocument();
    }
  });

  it("Program Ekibi değilse Kaldır yok", async () => {
    const section = await show(true, OWN);
    expect(within(section).queryByRole("button", { name: "Kaldır" })).not.toBeInTheDocument();
  });

  it("e-posta hiçbir yerde gösterilmez; yorum metni düz metindir", async () => {
    listProductComments.mockResolvedValue({
      ok: true,
      data: {
        approved: [{ ...APPROVED[0], body: "<img src=x onerror=alert(1)>" }],
        own: [],
      },
    });
    const { container } = render(
      await ProductComments({ productId: PRODUCT_ID, slug: "ornek-urun", signedIn: false }),
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).not.toMatch(/@/);
  });

  it("yorumlar okunamazsa bölüm kalır, hata metni gösterilir", async () => {
    listProductComments.mockResolvedValue({ ok: false, error: "Yorumlar şu an yüklenemiyor." });
    render(await ProductComments({ productId: PRODUCT_ID, slug: "ornek-urun", signedIn: false }));
    expect(screen.getByText("Yorumlar şu an yüklenemiyor.")).toBeInTheDocument();
  });
});
