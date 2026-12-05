import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IMAGE_MESSAGES } from "../image-rules";
import type { ImageUploadResponse, ProductImageView } from "../image-types";
import type { UploadHandle, UploadRequest } from "../upload-client";
import { ProductImages } from "./ProductImages";

const ID = "00000000-0000-4000-8000-0000000000aa";

/** Yüklemeyi testten bitirtmek için: her çağrı bekleyen bir söz döndürür. */
type Pending = { request: UploadRequest; resolve: (r: ImageUploadResponse) => void };
let pending: Pending[];
const upload = vi.fn((request: UploadRequest): UploadHandle => {
  let resolve!: (r: ImageUploadResponse) => void;
  const promise = new Promise<ImageUploadResponse>((r) => (resolve = r));
  pending.push({ request, resolve });
  return { promise, abort: vi.fn() };
});
const onUploadingChange = vi.fn();

function png(name: string, size = 10) {
  return new File([new Uint8Array(size)], name, { type: "image/png" });
}

function galleryImage(n: number): ProductImageView {
  return { id: `g${n}`, kind: "gallery", position: n, url: `https://imza.test/g${n}` };
}

function setup(initialImages: ProductImageView[] = []) {
  render(
    <ProductImages
      productId={ID}
      initialImages={initialImages}
      onUploadingChange={onUploadingChange}
      upload={upload}
    />,
  );
}

async function finish(index: number, result: ImageUploadResponse) {
  await act(async () => pending[index].resolve(result));
}

beforeEach(() => {
  pending = [];
  upload.mockClear();
  onUploadingChange.mockClear();
  // jsdom'da object URL yok.
  URL.createObjectURL = vi.fn(() => "blob:sentetik");
  URL.revokeObjectURL = vi.fn();
});

describe("ProductImages", () => {
  it("kuralları yükleme alanında yazar (AC-1.2.1-01/02/03)", () => {
    setup();
    expect(screen.getByText(/en az 1280×720 piksel/)).toBeInTheDocument();
    expect(screen.getByText(/en fazla 4 MB/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /en az 2, en fazla 8/ })).toBeInTheDocument();
  });

  it("galeri dosyalarını sırayla, birer birer yükler ve ilerlemeyi gösterir (AC-1.2.1-04)", async () => {
    setup();
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), [
      png("a.png"),
      png("b.png"),
    ]);

    expect(upload).toHaveBeenCalledTimes(1); // ikinci dosya sırada
    expect(onUploadingChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByText("Sırada bekliyor…")).toBeInTheDocument();

    act(() => pending[0].request.onProgress(0.4));
    expect(screen.getByText("Yükleniyor… %40")).toBeInTheDocument();

    await finish(0, { ok: true, image: galleryImage(1) });
    expect(upload).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("img", { name: "Galeri görseli 1" })).toBeInTheDocument();

    await finish(1, { ok: true, image: galleryImage(2) });
    expect(screen.getByRole("img", { name: "Galeri görseli 2" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Yüklemeler" })).toBeNull();
    expect(onUploadingChange).toHaveBeenLastCalledWith(false);
    expect(pending[0].request).toMatchObject({ productId: ID, kind: "gallery", crop: null });
  });

  it("başarısız yüklemede hatayı gösterir, tekrar yükletir (AC-1.2.1-04)", async () => {
    setup();
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("a.png"));
    await finish(0, { ok: false, error: "Görsel şu an yüklenemedi. Lütfen tekrar deneyin." });

    expect(screen.getByRole("alert")).toHaveTextContent("Görsel şu an yüklenemedi");
    // Başarısız dosya kaydı kilitlemez; kullanıcı tekrar deneyebilir ya da vazgeçebilir.
    expect(onUploadingChange).toHaveBeenLastCalledWith(false);

    await userEvent.click(screen.getByRole("button", { name: "Tekrar yükle" }));
    expect(upload).toHaveBeenCalledTimes(2);
    expect(onUploadingChange).toHaveBeenLastCalledWith(true);
    await finish(1, { ok: true, image: galleryImage(1) });
    expect(screen.getByRole("img", { name: "Galeri görseli 1" })).toBeInTheDocument();
  });

  it("türü ya da boyutu uymayan dosyayı yüklemeden reddeder", async () => {
    setup();
    const input = screen.getByLabelText("Galeri görseli ekle");
    const gif = new File(["x"], "anim.gif", { type: "image/gif" });
    await userEvent.upload(input, [gif, png("buyuk.png", 4 * 1024 * 1024 + 1)], {
      applyAccept: false,
    });
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(`anim.gif: ${IMAGE_MESSAGES.invalidType}`)).toBeInTheDocument();
    expect(within(alert).getByText(`buyuk.png: ${IMAGE_MESSAGES.tooLarge}`)).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
  });

  it("galeride kalan yerden fazla dosyayı almaz; dolunca seçim alanını kaldırır", async () => {
    setup(Array.from({ length: 7 }, (_, i) => galleryImage(i + 1)));
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), [
      png("a.png"),
      png("b.png"),
    ]);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(`b.png: ${IMAGE_MESSAGES.galleryFull}`);
    expect(screen.queryByLabelText("Galeri görseli ekle")).toBeNull();
  });

  it("kapak seçilince 16:9 kırpma alanı açılır; alan seçilmeden yüklenmez", async () => {
    setup();
    await userEvent.upload(screen.getByLabelText("Kapak görseli seç"), png("kapak.png"));
    expect(screen.getByTestId("cover-cropper")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kapağı yükle" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(screen.getByLabelText("Kapak görseli seç")).toBeInTheDocument();
  });

  it("kapak varsa yeni kapak seçtirmez", () => {
    setup([{ id: "c", kind: "cover", position: 0, url: "https://imza.test/c" }]);
    expect(screen.getByRole("img", { name: "Kapak görseli" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Kapak görseli seç")).toBeNull();
  });
});
