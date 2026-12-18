import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SELECTION_QR_UNAVAILABLE, type SelectionShareLink } from "../types";
import { LINK_COPIED, LINK_COPY_FAILED, SelectionSharePanel } from "./SelectionSharePanel";

const { getSelectionQrPng } = vi.hoisted(() => ({ getSelectionQrPng: vi.fn() }));
vi.mock("../actions", () => ({ getSelectionQrPng }));

// Sentetik veri.
const ID = "00000000-0000-4000-8000-0000000000aa";
const SHARE: SelectionShareLink = {
  code: "AB2CD3EF",
  url: "https://marketplace.divizyon.dev/s/AB2CD3EF",
  display: "marketplace.divizyon.dev/s/AB2CD3EF",
  qr_svg: '<svg data-testid="qr-svg"></svg>',
};

const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:qr");
const revokeObjectURL = vi.fn();
let downloads: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  downloads = [];
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
  // jsdom gezinmeyi desteklemez; indirilen dosya adını yakalar.
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function setup() {
  const user = userEvent.setup();
  render(<SelectionSharePanel selectionId={ID} share={SHARE} />);
  return { user };
}

describe("SelectionSharePanel (T-068 · AC-4.1.5-02)", () => {
  it("işaretsiz kısa bağlantı ve QR önizlemesi görünür", () => {
    setup();

    expect(screen.getByRole("heading", { name: "Paylaş" })).toBeInTheDocument();
    expect(screen.getByTestId("selection-share-link")).toHaveTextContent(SHARE.display);
    expect(screen.getByTestId("selection-share-link")).not.toHaveTextContent("via=");
    expect(screen.getByRole("img", { name: "Seçkinin QR kodu" })).toContainElement(
      screen.getByTestId("qr-svg"),
    );
  });

  it("Kopyala işaretsiz bağlantıyı panoya yazar", async () => {
    const { user } = setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    await user.click(screen.getByRole("button", { name: "Kopyala" }));
    expect(writeText).toHaveBeenCalledWith(SHARE.url);
    expect(await screen.findByRole("status")).toHaveTextContent(LINK_COPIED);
  });

  it("pano kullanılamazsa ne yapılacağını söyler", async () => {
    const { user } = setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("izin yok"));

    await user.click(screen.getByRole("button", { name: "Kopyala" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(LINK_COPY_FAILED);
  });

  it("SVG indir sunucudan gelen QR'ı dosya olarak indirir", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "SVG indir" }));
    expect(downloads).toEqual(["secki-AB2CD3EF-qr.svg"]);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe("image/svg+xml");
    expect(await blob.text()).toBe(SHARE.qr_svg);
    expect(getSelectionQrPng).not.toHaveBeenCalled();
  });

  it("PNG indir PNG'yi sunucuda üretir (seçki kimliğiyle) ve indirir", async () => {
    getSelectionQrPng.mockResolvedValue({ ok: true, code: "AB2CD3EF", png_base64: btoa("png") });
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "PNG indir" }));
    await waitFor(() => expect(downloads).toEqual(["secki-AB2CD3EF-qr.png"]));
    expect(getSelectionQrPng).toHaveBeenCalledWith(ID);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe("image/png");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:qr");
  });

  it("PNG üretilemezse hata gösterilir, dosya inmez", async () => {
    getSelectionQrPng.mockResolvedValue({ ok: false, error: SELECTION_QR_UNAVAILABLE });
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "PNG indir" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(SELECTION_QR_UNAVAILABLE);
    expect(downloads).toEqual([]);
  });
});
