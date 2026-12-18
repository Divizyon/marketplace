// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { get_return_selection } = vi.hoisted(() => ({ get_return_selection: vi.fn() }));
vi.mock("@/features/selection/queries", () => ({ get_return_selection }));

import SelectionUnavailablePage from "./page";

const SELECTION_ID = "5e1ec710-0000-4000-8000-000000000001";

async function html(kind?: string, selection?: string) {
  const stream = await renderToReadableStream(
    <SelectionUnavailablePage searchParams={Promise.resolve({ kind, selection })} />,
  );
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  get_return_selection.mockReset().mockResolvedValue(null);
});

describe("/selections/unavailable", () => {
  it("varsayılan: erişime kapalı", async () => {
    expect(await html()).toContain("Bu seçki şu anda erişime kapalı");
  });

  it("kind=product: Sayfa bulunamadı; diğer değerler yok sayılır", async () => {
    expect(await html("product")).toContain("Sayfa bulunamadı");
    expect(await html("not_found")).toContain("Bu seçki şu anda erişime kapalı");
    expect(get_return_selection).not.toHaveBeenCalled();
  });

  it("kind=product ve Yayındaki seçki: seçkiye dönüş bağlantısı (AC-4.3.1-04)", async () => {
    get_return_selection.mockResolvedValue({ id: SELECTION_ID, title: "Demo Day" });
    const page = await html("product", SELECTION_ID);
    expect(get_return_selection).toHaveBeenCalledWith(SELECTION_ID);
    expect(page).toContain("Sayfa bulunamadı");
    expect(page).toContain("Demo Day<!-- --> seçkisine dön");
    expect(page).toContain(`href="/selections/${SELECTION_ID}"`);
    expect(page).toContain("Vitrine dön");
  });

  it("seçki Yayında değil, yok ya da biçimsiz: eski ekran, seçki kimliği sayfaya yazılmaz", async () => {
    for (const selection of [SELECTION_ID, "biçimsiz"]) {
      const page = await html("product", selection);
      expect(page).toContain("Sayfa bulunamadı");
      expect(page).toContain("Vitrine git");
      expect(page).not.toContain("seçkisine dön");
      expect(page).not.toContain(selection);
    }
  });

  it("seçki parametresi yalnızca kind=product ile okunur", async () => {
    get_return_selection.mockResolvedValue({ id: SELECTION_ID, title: "Demo Day" });
    const page = await html(undefined, SELECTION_ID);
    expect(page).toContain("Bu seçki şu anda erişime kapalı");
    expect(get_return_selection).not.toHaveBeenCalled();
  });
});
