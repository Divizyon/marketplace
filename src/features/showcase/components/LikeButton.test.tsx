import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { push, refresh, setProductLike } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  setProductLike: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("../like-actions", () => ({ setProductLike }));

const { LikeButton } = await import("./LikeButton");

// Sentetik veri (repo public).
const PROPS = { productId: "00000000-0000-4000-8000-000000000001", slug: "ornek-urun" };

afterEach(() => vi.clearAllMocks());

describe("LikeButton (T-152)", () => {
  it("girişsiz: basınca girişe, sonra ürün sayfasına yönlendirir; beğeni yazmaz", async () => {
    const user = userEvent.setup();
    render(<LikeButton {...PROPS} signedIn={false} liked={false} />);

    await user.click(screen.getByRole("button", { name: "Beğen" }));

    expect(push).toHaveBeenCalledWith("/login?next=%2Fshowcase%2Fornek-urun");
    expect(setProductLike).not.toHaveBeenCalled();
  });

  it("aç/kapa: basılı durumu aria-pressed ve 'Beğendin' etiketiyle gösterir", async () => {
    setProductLike.mockImplementation(async (_id: string, liked: boolean) => ({ ok: true, liked }));
    const user = userEvent.setup();
    render(<LikeButton {...PROPS} signedIn liked={false} />);

    const button = screen.getByRole("button", { name: "Beğen" });
    expect(button).toHaveAttribute("aria-pressed", "false");

    await user.click(button);
    expect(screen.getByRole("button", { name: "Beğendin" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(setProductLike).toHaveBeenLastCalledWith(PROPS.productId, true);

    await user.click(screen.getByRole("button", { name: "Beğendin" }));
    expect(screen.getByRole("button", { name: "Beğen" })).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(setProductLike).toHaveBeenLastCalledWith(PROPS.productId, false));
  });

  it("hata: iyimser değişiklik geri alınır ve hata kutusu görünür", async () => {
    setProductLike.mockResolvedValue({
      ok: false,
      reason: "unavailable",
      error: "Bu ürün şu an beğenilemiyor.",
    });
    const user = userEvent.setup();
    render(<LikeButton {...PROPS} signedIn liked={false} />);

    await user.click(screen.getByRole("button", { name: "Beğen" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Bu ürün şu an beğenilemiyor.");
    expect(screen.getByRole("button", { name: "Beğen" })).toHaveAttribute("aria-pressed", "false");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("girişte önceden beğenilmiş ürün basılı açılır", () => {
    render(<LikeButton {...PROPS} signedIn liked />);
    expect(screen.getByRole("button", { name: "Beğendin" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
