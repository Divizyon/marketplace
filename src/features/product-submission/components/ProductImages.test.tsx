import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IMAGE_MESSAGES } from "../image-rules";
import type { ImageUploadResponse, ProductImageView } from "../image-types";
import { read_pending_uploads, write_pending_upload } from "../pending_uploads";
import type { UploadHandle, UploadRequest } from "../upload-client";

// Server action modülü sunucu kodunu içeri aktarır; bileşen testinde taklit edilir.
vi.mock("../image-actions", () => ({
  deleteProductImage: vi.fn(),
  reorderGallery: vi.fn(),
}));

const { applyGalleryOrder, ProductImages } = await import("./ProductImages");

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
const deleteImage = vi.fn();
const saveGalleryOrder = vi.fn();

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
      deleteImage={deleteImage}
      saveGalleryOrder={saveGalleryOrder}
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
  deleteImage.mockReset().mockResolvedValue({ ok: true });
  saveGalleryOrder.mockReset().mockResolvedValue({ ok: true });
  // jsdom'da object URL yok.
  URL.createObjectURL = vi.fn(() => "blob:sentetik");
  URL.revokeObjectURL = vi.fn();
  localStorage.clear();
});

describe("ProductImages", () => {
  it("kuralları yükleme alanında yazar (AC-1.2.1-01/02/03)", () => {
    setup();
    expect(screen.getByText(/en az 1500×500 piksel/)).toBeInTheDocument();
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
    expect(pending[0].request.uploadId).toBeTruthy();
    expect(pending[1].request.uploadId).toBe(pending[0].request.uploadId);
    expect(onUploadingChange).toHaveBeenLastCalledWith(true);
    await finish(1, { ok: true, image: galleryImage(1) });
    expect(screen.getByRole("img", { name: "Galeri görseli 1" })).toBeInTheDocument();
  });

  it("bağlantı hatasında yarım görsel eklemez; hata ve tekrar yükleme gösterir (T-007 · TS-F1.2-012)", async () => {
    setup();
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("buyuk.jpg"));
    act(() => pending[0].request.onProgress(0.6));
    await finish(0, {
      ok: false,
      error: "Bağlantı hatası nedeniyle görsel yüklenemedi. Lütfen tekrar deneyin.",
    });

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByText(/önizleme şu an gösterilemiyor/)).toBeNull();
    const row = within(screen.getByRole("list", { name: "Yüklemeler" }));
    expect(row.getByRole("alert")).toHaveTextContent("Bağlantı hatası");
    expect(row.getByRole("button", { name: "Tekrar yükle" })).toBeInTheDocument();
    expect(row.getByRole("button", { name: "Vazgeç" })).toBeInTheDocument();
    expect(onUploadingChange).toHaveBeenLastCalledWith(false);
  });

  it("önizleme yüklenemezse kırık kutu yerine açıklama gösterir, bağlantı gelince yeniden dener (T-007)", async () => {
    const refresh = vi.spyOn(globalThis, "fetch");
    refresh.mockResolvedValueOnce(Response.json({ url: "https://imza.test/g1?token=yeni" }));
    refresh.mockResolvedValueOnce(Response.json({ url: "https://imza.test/g1?token=son" }));
    setup([galleryImage(1), galleryImage(2)]);
    const first = screen.getByRole("img", { name: "Galeri görseli 1" });

    act(() => {
      first.dispatchEvent(new Event("error"));
    });
    expect(screen.queryByRole("img", { name: "Galeri görseli 1" })).toBeNull();
    expect(screen.getByText(/Galeri görseli 1: önizleme şu an gösterilemiyor/)).toBeInTheDocument();
    // Diğer görsel etkilenmez.
    expect(screen.getByRole("img", { name: "Galeri görseli 2" })).toBeInTheDocument();

    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    const again = screen.getByRole("img", { name: "Galeri görseli 1" });
    expect(again).toHaveAttribute("src", "https://imza.test/g1?token=yeni");

    act(() => {
      again.dispatchEvent(new Event("error"));
    });
    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 1: yeniden göster" }));
    expect(screen.getByRole("img", { name: "Galeri görseli 1" })).toHaveAttribute(
      "src",
      "https://imza.test/g1?token=son",
    );
    expect(refresh).toHaveBeenCalledWith(`/products/${ID}/images?imageId=g1`);
    refresh.mockRestore();
  });

  it("ilk görüntüleme imza üretemediyse yeni adres isteyebilir", async () => {
    const refresh = vi.spyOn(globalThis, "fetch");
    refresh.mockResolvedValueOnce(Response.json({ url: null }));
    refresh.mockResolvedValueOnce(Response.json({ url: "https://imza.test/g1" }));
    setup([{ ...galleryImage(1), url: null }]);
    const retry = screen.getByRole("button", { name: "Galeri görseli 1: yeniden göster" });
    await userEvent.click(retry);
    expect(retry).toBeEnabled();
    await userEvent.click(retry);
    expect(screen.getByRole("img", { name: "Galeri görseli 1" })).toBeInTheDocument();
    refresh.mockRestore();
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

  it("kapak seçilince 3:1 kırpma alanı açılır; alan seçilmeden yüklenmez", async () => {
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

  it("kapak önizlemesi kapak oranında çizilir, galeri önizlemesi değil", () => {
    setup([
      { id: "c", kind: "cover", position: 0, url: "https://imza.test/c" },
      { id: "g1", kind: "gallery", position: 1, url: "https://imza.test/g1" },
    ]);
    expect(screen.getByRole("img", { name: "Kapak görseli" }).className).toMatch(/cover/);
    expect(screen.getByRole("img", { name: "Galeri görseli 1" }).className).not.toMatch(/cover/);
  });
});

describe("ProductImages · ekran kapanınca kuyruk durur (PR #49 inceleme yorumu, madde 2)", () => {
  it("süren yükleme iptal edilir; sıradaki dosya hiç başlatılmaz, state güncellenmez", async () => {
    // Gerçek XHR gibi: abort() bekleyen sözü "iptal edildi" sonucuyla çözer. Eski kodda döngü bu
    // sonuçtan sonra sıradaki dosyayı başlatıyordu.
    const aborts: ReturnType<typeof vi.fn>[] = [];
    const abortingUpload = vi.fn((request: UploadRequest): UploadHandle => {
      let resolve!: (r: ImageUploadResponse) => void;
      const promise = new Promise<ImageUploadResponse>((r) => (resolve = r));
      const abort = vi.fn(() => resolve({ ok: false, error: "Yükleme iptal edildi." }));
      aborts.push(abort);
      void request;
      return { promise, abort };
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const { unmount } = render(
      <ProductImages
        productId={ID}
        initialImages={[]}
        onUploadingChange={onUploadingChange}
        upload={abortingUpload}
      />,
    );
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), [
      png("bir.png"),
      png("iki.png"),
    ]);
    expect(abortingUpload).toHaveBeenCalledTimes(1);
    expect(abortingUpload.mock.calls[0][0].file.name).toBe("bir.png");
    const changesBeforeUnmount = onUploadingChange.mock.calls.length;

    await act(async () => unmount());
    // İptalin çözdüğü sözün ardından döngünün devam etme fırsatı olsun.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(aborts[0]).toHaveBeenCalledTimes(1);
    // İkinci dosya için upload hiç çağrılmadı.
    expect(abortingUpload).toHaveBeenCalledTimes(1);
    expect(abortingUpload.mock.calls.some(([r]) => r.file.name === "iki.png")).toBe(false);
    // Kapandıktan sonra üst bileşene bildirim (state güncellemesi) yok.
    expect(onUploadingChange).toHaveBeenCalledTimes(changesBeforeUnmount);
    // React'ın kapanmış bileşene güncelleme ya da act uyarısı yok.
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

const COVER: ProductImageView = { id: "c", kind: "cover", position: 0, url: "https://imza.test/c" };

/** Galeri görsellerinin ekrandaki sırası (imzalı URL'lerinden). */
function galleryOrder() {
  return screen
    .getAllByRole("img")
    .map((img) => img.getAttribute("src"))
    .filter((src) => src?.includes("/g"));
}

describe("ProductImages · yönetim (T-008 · AC-1.2.1-05)", () => {
  it("eksikleri uyarı olarak gösterir", () => {
    setup([galleryImage(1)]);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(IMAGE_MESSAGES.coverMissing);
    expect(status).toHaveTextContent("En az 2 galeri görseli ekleyin (1 eksik).");
  });

  it("kapak ve en az 2 galeri görseli varsa uyarı yoktur", () => {
    setup([COVER, galleryImage(1), galleryImage(2)]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("kapak tek tıkla silinir, yeni kapak seçimi açılır ve eksik uyarısı çıkar", async () => {
    setup([COVER, galleryImage(1), galleryImage(2)]);
    await userEvent.click(screen.getByRole("button", { name: "Kapağı sil" }));

    expect(deleteImage).toHaveBeenCalledWith(ID, "c");
    expect(screen.queryByRole("img", { name: "Kapak görseli" })).toBeNull();
    expect(screen.getByLabelText("Kapak görseli seç")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(IMAGE_MESSAGES.coverMissing);
  });

  it("galeri görseli tek tıkla silinir; galeri 2'nin altına düşünce uyarı çıkar", async () => {
    setup([COVER, galleryImage(1), galleryImage(2)]);
    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 2: sil" }));

    expect(deleteImage).toHaveBeenCalledWith(ID, "g2");
    expect(screen.queryByRole("img", { name: "Galeri görseli 2" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("1 eksik");
  });

  it("silme başarısızsa görsel yerinde kalır ve hata gösterilir", async () => {
    deleteImage.mockResolvedValue({ ok: false, error: "Görsel şu an silinemedi." });
    setup([COVER, galleryImage(1), galleryImage(2)]);
    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 1: sil" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Görsel şu an silinemedi.");
    expect(screen.getByRole("img", { name: "Galeri görseli 1" })).toBeInTheDocument();
  });

  it("öne al / geri al yeni sırayı kaydeder ve ekranda gösterir", async () => {
    setup([COVER, galleryImage(1), galleryImage(2), galleryImage(3)]);
    expect(screen.getByRole("button", { name: "Galeri görseli 1: öne al" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Galeri görseli 3: geri al" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 3: öne al" }));
    expect(saveGalleryOrder).toHaveBeenLastCalledWith(ID, ["g1", "g3", "g2"]);
    expect(galleryOrder()).toEqual([
      "https://imza.test/g1",
      "https://imza.test/g3",
      "https://imza.test/g2",
    ]);

    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 1: geri al" }));
    expect(saveGalleryOrder).toHaveBeenLastCalledWith(ID, ["g3", "g1", "g2"]);
  });

  it("sıra kaydedilemezse eski sıra korunur ve hata gösterilir", async () => {
    saveGalleryOrder.mockResolvedValue({
      ok: false,
      error: "Görseller başka bir oturumda değişmiş.",
    });
    setup([COVER, galleryImage(1), galleryImage(2)]);
    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 2: öne al" }));

    expect(screen.getByRole("alert")).toHaveTextContent("başka bir oturumda değişmiş");
    expect(galleryOrder()).toEqual(["https://imza.test/g1", "https://imza.test/g2"]);
  });

  it("galeri başka oturumda değiştiyse sunucunun döndürdüğü güncel galeriyi gösterir", async () => {
    saveGalleryOrder.mockResolvedValue({
      ok: false,
      error: "Galeri başka bir oturumda değişmiş; güncel galeri yüklendi.",
      images: [COVER, galleryImage(1), galleryImage(2), galleryImage(3)],
    });
    setup([COVER, galleryImage(1), galleryImage(2)]);
    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 2: öne al" }));

    expect(screen.getByRole("alert")).toHaveTextContent("güncel galeri yüklendi");
    expect(galleryOrder()).toEqual([
      "https://imza.test/g1",
      "https://imza.test/g2",
      "https://imza.test/g3",
    ]);
  });

  it("yükleme sürerken sıra değiştirilemez", async () => {
    setup([COVER, galleryImage(1), galleryImage(2)]);
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("a.png"));
    expect(screen.getByRole("button", { name: "Galeri görseli 2: öne al" })).toBeDisabled();
    await finish(0, { ok: true, image: galleryImage(3) });
    expect(screen.getByRole("button", { name: "Galeri görseli 2: öne al" })).toBeEnabled();
  });
});

describe("ProductImages · sıra ile yükleme aynı anda çalışmaz (PR #49 inceleme yorumu, 7 Ara)", () => {
  it("sıra kaydedilirken seçilen dosya bekler; kayıt bitince yüklenir ve galeriden kaybolmaz", async () => {
    let resolveOrder!: (r: { ok: true }) => void;
    saveGalleryOrder.mockImplementation(() => new Promise<{ ok: true }>((r) => (resolveOrder = r)));
    setup([COVER, galleryImage(1), galleryImage(2)]);

    await userEvent.click(screen.getByRole("button", { name: "Galeri görseli 2: öne al" }));
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("yeni.png"));

    // Sıra kaydı sürerken yükleme başlamaz; dosya kuyrukta bekler.
    expect(upload).not.toHaveBeenCalled();
    expect(screen.getByText("Sırada bekliyor…")).toBeInTheDocument();

    await act(async () => resolveOrder({ ok: true }));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(galleryOrder()).toEqual(["https://imza.test/g2", "https://imza.test/g1"]);

    await finish(0, { ok: true, image: galleryImage(3) });
    expect(galleryOrder()).toEqual([
      "https://imza.test/g2",
      "https://imza.test/g1",
      "https://imza.test/g3",
    ]);
  });
});

describe("applyGalleryOrder", () => {
  it("kaydedilen sırayı güncel listeye uygular; sırada olmayan görsel sona eklenir", () => {
    const result = applyGalleryOrder(
      [COVER, galleryImage(1), galleryImage(2), galleryImage(3)],
      ["g2", "g1"],
    );
    expect(result.map((i) => [i.id, i.position])).toEqual([
      ["c", 0],
      ["g2", 1],
      ["g1", 2],
      ["g3", 3],
    ]);
  });

  it("listede artık olmayan kimliği yok sayar", () => {
    const result = applyGalleryOrder([galleryImage(1)], ["g9", "g1"]);
    expect(result.map((i) => [i.id, i.position])).toEqual([["g1", 1]]);
  });
});

describe("ProductImages · yarıda kalan yükleme (AC-1.6.1-06)", () => {
  const stale = (id: string, kind: "cover" | "gallery", file_name: string) =>
    write_pending_upload(ID, { id, kind, file_name, started_at: 1 });
  const warning = (name: string) =>
    screen.findByText(`‘${name}’ yüklemesi tamamlanmadı, lütfen tekrar yükleyin`);

  it("yükleme sürerken kayıt yazar, başarıyla bitince siler; yarım dosya görsel listesine girmez", async () => {
    setup();
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("a.png"));
    expect(read_pending_uploads(ID)).toMatchObject([{ kind: "gallery", file_name: "a.png" }]);

    await finish(0, { ok: true, image: galleryImage(1) });
    expect(read_pending_uploads(ID)).toEqual([]);
  });

  it("kullanıcı Vazgeç deyince kaydı siler", async () => {
    setup();
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("a.png"));
    await finish(0, { ok: false, error: "Bağlantı hatası." });
    expect(read_pending_uploads(ID)).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(read_pending_uploads(ID)).toEqual([]);
  });

  it("sayfa yeniden açılınca yarım kalan yükleme için uyarı gösterir, görsel eklemez", async () => {
    stale("k1", "cover", "kapak.png");
    stale("g1", "gallery", "galeri.png");
    setup();

    expect(await warning("kapak.png")).toBeInTheDocument();
    expect(await warning("galeri.png")).toBeInTheDocument();
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(upload).not.toHaveBeenCalled();
  });

  it("Kapat uyarıyı ve kaydı temizler", async () => {
    stale("g1", "gallery", "galeri.png");
    setup();
    await warning("galeri.png");

    await userEvent.click(screen.getByRole("button", { name: "Kapat" }));
    expect(screen.queryByText(/yüklemesi tamamlanmadı/)).not.toBeInTheDocument();
    expect(read_pending_uploads(ID)).toEqual([]);
  });

  it("aynı görsel yeniden yüklenince uyarı ve kayıt temizlenir; başkasınınki kalır", async () => {
    stale("g1", "gallery", "galeri.png");
    stale("g2", "gallery", "baska.png");
    setup();
    await warning("galeri.png");

    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("galeri.png"));
    expect(screen.queryByText(/‘galeri.png’ yüklemesi/)).not.toBeInTheDocument();
    expect(await warning("baska.png")).toBeInTheDocument();
    expect(read_pending_uploads(ID).map((e) => e.file_name)).toEqual(["baska.png", "galeri.png"]);
  });

  it("yükleme sürerken ekran kapanırsa kayıt kalır ve sonraki açılışta bildirilir", async () => {
    const first = render(
      <ProductImages
        productId={ID}
        initialImages={[]}
        onUploadingChange={onUploadingChange}
        upload={upload}
      />,
    );
    await userEvent.upload(screen.getByLabelText("Galeri görseli ekle"), png("yarim.png"));
    first.unmount();

    setup();
    expect(await warning("yarim.png")).toBeInTheDocument();
  });
});

describe("ProductImages · logo (T-156)", () => {
  it("logo isteğe bağlıdır: seçilince kare kırpma alanı açılır, alan seçilmeden yüklenmez", async () => {
    setup([
      { id: "c", kind: "cover", position: 0, url: "https://imza.test/c" },
      galleryImage(1),
      galleryImage(2),
    ]);
    expect(screen.queryByRole("status")).toBeNull();
    await userEvent.upload(screen.getByLabelText("Logo seç"), png("logo.png"));
    expect(screen.getByTestId("logo-cropper")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logoyu yükle" })).toBeDisabled();
  });

  it("logo varsa yenisini seçtirmez, tek tıkla silinir", async () => {
    setup([{ id: "l", kind: "logo", position: 0, url: "https://imza.test/l" }]);
    expect(screen.getByRole("img", { name: "Logo" }).className).toMatch(/logo/);
    expect(screen.queryByLabelText("Logo seç")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Logoyu sil" }));
    expect(deleteImage).toHaveBeenCalledWith(ID, "l");
    expect(screen.getByLabelText("Logo seç")).toBeInTheDocument();
  });
});
