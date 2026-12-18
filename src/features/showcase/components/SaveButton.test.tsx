import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveButton } from "./SaveButton";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const PRODUCT = { slug: "ornek-urun", name: "Örnek Ürün", summary: "Sentetik", category: "" };

afterEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("SaveButton (T-153, PO kararı 18 Ara)", () => {
  it("girişsiz: düğme görünür, basınca girişe yönlendirir ve listeye yazmaz", async () => {
    const user = userEvent.setup();
    render(<SaveButton product={PRODUCT} signedIn={false} />);

    await user.click(screen.getByRole("button", { name: "Kaydet" }));

    expect(push).toHaveBeenCalledWith("/login?next=%2Fshowcase%2Fornek-urun");
    expect(window.localStorage.getItem("dvz:saved")).toBeNull();
    expect(screen.getByRole("button", { name: "Kaydet" })).toHaveAttribute("aria-pressed", "false");
  });

  it("girişli: basınca listeye kaydeder, yönlendirmez", async () => {
    const user = userEvent.setup();
    render(<SaveButton product={PRODUCT} signedIn />);

    await user.click(screen.getByRole("button", { name: "Kaydet" }));

    expect(push).not.toHaveBeenCalled();
    expect(JSON.parse(window.localStorage.getItem("dvz:saved") ?? "[]")).toEqual([PRODUCT]);
    expect(screen.getByRole("button", { name: "Kaydedildi" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
