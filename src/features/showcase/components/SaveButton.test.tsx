import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecordVisit, SaveButton } from "./SaveButton";

const { push, replace, nav } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  nav: { query: "" },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => "/showcase/ornek-urun",
  useSearchParams: () => new URLSearchParams(nav.query),
}));

const PRODUCT = { slug: "ornek-urun", name: "Örnek Ürün", summary: "Sentetik", category: "" };

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null)),
  );
});

afterEach(() => {
  nav.query = "";
  window.localStorage.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("RecordVisit (T-153)", () => {
  const stubFetch = () => {
    const fetch = vi.fn(async () => new Response(null));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("girişsiz: Son baktıkların'a yazmaz, bakılma sayacına yine bildirir", () => {
    const fetch = stubFetch();
    render(<RecordVisit product={PRODUCT} signedIn={false} />);

    expect(window.localStorage.getItem("dvz:recent")).toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      "/api/product-view",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("girişli: ürünü Son baktıkların'ın başına yazar", () => {
    stubFetch();
    render(<RecordVisit product={PRODUCT} signedIn />);

    expect(JSON.parse(window.localStorage.getItem("dvz:recent") ?? "[]")).toEqual([PRODUCT]);
  });
});

describe("SaveButton (T-153, PO kararı 18 Ara)", () => {
  it("girişsiz: düğme görünür, basınca girişe yönlendirir ve listeye yazmaz", async () => {
    const user = userEvent.setup();
    render(<SaveButton product={PRODUCT} signedIn={false} />);

    await user.click(screen.getByRole("button", { name: "Kaydet" }));

    expect(push).toHaveBeenCalledWith("/login?next=%2Fshowcase%2Fornek-urun%3Fsonra%3Dkaydet");
    expect(window.localStorage.getItem("dvz:saved")).toBeNull();
    expect(screen.getByRole("button", { name: "Kaydet" })).toHaveAttribute("aria-pressed", "false");
  });

  it("T-163: kaydetme sayaca bildirilir, kaydı geri almak bildirilmez", async () => {
    const user = userEvent.setup();
    render(<SaveButton product={PRODUCT} signedIn />);

    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    await user.click(screen.getByRole("button", { name: "Kaydedildi" }));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/api/product-save", {
      method: "POST",
      body: JSON.stringify({ slug: PRODUCT.slug }),
    });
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

describe("SaveButton girişten dönüş (T-162)", () => {
  const saved = () => JSON.parse(window.localStorage.getItem("dvz:saved") ?? "[]");

  it("sonra=kaydet: ürünü bir kez kaydeder ve parametreyi adresten siler", () => {
    nav.query = "sonra=kaydet";
    const { rerender } = render(<SaveButton product={PRODUCT} signedIn />);

    expect(saved()).toEqual([PRODUCT]);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/showcase/ornek-urun", { scroll: false });
    expect(screen.getByRole("button", { name: "Kaydedildi" })).toBeInTheDocument();

    // Yenileme: adres artık parametresizdir, işlem tekrar etmez.
    nav.query = "";
    rerender(<SaveButton product={PRODUCT} signedIn />);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(saved()).toEqual([PRODUCT]);
  });

  it("zaten kayıtlıysa dokunmaz (kaldırmaz)", () => {
    window.localStorage.setItem("dvz:saved", JSON.stringify([PRODUCT]));
    nav.query = "sonra=kaydet";
    render(<SaveButton product={PRODUCT} signedIn />);

    expect(saved()).toEqual([PRODUCT]);
    expect(screen.getByRole("button", { name: "Kaydedildi" })).toBeInTheDocument();
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("diğer sorgu parametrelerini korur", () => {
    nav.query = "yorum=1&sonra=kaydet";
    render(<SaveButton product={PRODUCT} signedIn />);

    expect(replace).toHaveBeenCalledWith("/showcase/ornek-urun?yorum=1", { scroll: false });
  });

  it("girişsizde, başka değerde ya da parametresizde işlem yapmaz", () => {
    nav.query = "sonra=kaydet";
    const { unmount } = render(<SaveButton product={PRODUCT} signedIn={false} />);
    unmount();
    nav.query = "sonra=begen";
    render(<SaveButton product={PRODUCT} signedIn />);

    expect(saved()).toEqual([]);
    expect(replace).not.toHaveBeenCalled();
  });
});
