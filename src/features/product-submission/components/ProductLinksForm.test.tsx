import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Result } from "@/shared/result";
import type {
  LinkCheckResult,
  ProductLink,
  SaveLinksRevisionState,
  SaveLinksState,
} from "../links-types";
import { ProductLinksForm } from "./ProductLinksForm";

const saveProductLinks = vi.fn<(fd: FormData) => Promise<SaveLinksState>>();
const checkProductLinks = vi.fn<(id: string) => Promise<Result<LinkCheckResult[]>>>();
const saveProductLinksRevision = vi.fn<(fd: FormData) => Promise<SaveLinksRevisionState>>();
const checkRevisionLinks = vi.fn<(id: string) => Promise<Result<LinkCheckResult[]>>>();
vi.mock("../links-actions", () => ({
  saveProductLinks: (fd: FormData) => saveProductLinks(fd),
  checkProductLinks: (id: string) => checkProductLinks(id),
  saveProductLinksRevision: (fd: FormData) => saveProductLinksRevision(fd),
  checkRevisionLinks: (id: string) => checkRevisionLinks(id),
}));

// Sentetik veriler.
const PRODUCT_ID = "00000000-0000-4000-8000-0000000000aa";
const V1 = "2026-12-05T10:00:00.000000+00:00";
const V2 = "2026-12-05T10:05:00.000000+00:00";
const CHECKED_AT = "2026-12-05T10:06:00.000Z";

const OPTIONS = [
  { value: "live_demo", label: "Canlı Demo" },
  { value: "app_store", label: "App Store" },
  { value: "play_store", label: "Play Store" },
  { value: "source_code", label: "Kaynak Kod" },
  { value: "docs", label: "Dokümantasyon" },
] as const;

const DEMO: ProductLink = {
  link_type: "live_demo",
  title: "Demo",
  url: "https://demo.example.com",
  check_status: null,
  checked_at: null,
};

function renderForm(links: ProductLink[] = [], videoUrl: string | null = null) {
  return render(
    <ProductLinksForm
      productId={PRODUCT_ID}
      updatedAt={V1}
      options={[...OPTIONS]}
      links={links}
      videoUrl={videoUrl}
    />,
  );
}

const group = (name: string) => within(screen.getByRole("group", { name }));

beforeEach(() => {
  saveProductLinks.mockReset();
  saveProductLinksRevision.mockReset();
  checkRevisionLinks.mockReset();
  checkProductLinks.mockReset();
  saveProductLinks.mockResolvedValue({ success: true, updated_at: V2, links: [DEMO] });
  checkProductLinks.mockResolvedValue({
    ok: true,
    data: [{ link_type: "live_demo", check_status: "ok", checked_at: CHECKED_AT }],
  });
});

describe("ProductLinksForm", () => {
  it("her tür için tek satır ve video alanı gösterir (AC-1.2.2-01, 04)", () => {
    renderForm();
    for (const { label } of OPTIONS) {
      expect(group(label).getByLabelText("Başlık")).toBeInTheDocument();
      expect(group(label).getByLabelText("Adres")).toBeInTheDocument();
    }
    expect(screen.getByLabelText("YouTube, Loom ya da Vimeo bağlantısı")).toBeInTheDocument();
  });

  it("kayıtlı değerleri ve kontrol durumunu gösterir", () => {
    renderForm([{ ...DEMO, check_status: "failed", checked_at: CHECKED_AT }], "https://youtu.be/x");
    expect(group("Canlı Demo").getByLabelText("Başlık")).toHaveValue("Demo");
    expect(screen.getByRole("status", { name: "Canlı Demo kontrol durumu" })).toHaveTextContent(
      /Hatalı: bağlantıya erişilemedi/,
    );
    expect(screen.getByLabelText("YouTube, Loom ya da Vimeo bağlantısı")).toHaveValue(
      "https://youtu.be/x",
    );
  });

  it("HTTPS olmayan adreste uyarır ve sunucuya göndermez (AC-1.2.2-02)", async () => {
    renderForm();
    await userEvent.type(group("Canlı Demo").getByLabelText("Başlık"), "Demo");
    await userEvent.type(group("Canlı Demo").getByLabelText("Adres"), "http://demo.example.com");
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));

    expect(group("Canlı Demo").getByText("Adres https:// ile başlamalıdır.")).toBeInTheDocument();
    expect(saveProductLinks).not.toHaveBeenCalled();
  });

  it("başlıksız adreste başlık zorunlu uyarısı", async () => {
    renderForm();
    await userEvent.type(
      group("Dokümantasyon").getByLabelText("Adres"),
      "https://docs.example.com",
    );
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    expect(group("Dokümantasyon").getByText("Başlık zorunludur.")).toBeInTheDocument();
    expect(saveProductLinks).not.toHaveBeenCalled();
  });

  it("kayıttan sonra kontrolü çağırır ve sonucu gösterir (AC-1.2.2-03 · B-15)", async () => {
    let finishCheck: (r: Result<LinkCheckResult[]>) => void = () => {};
    checkProductLinks.mockReturnValue(new Promise((resolve) => (finishCheck = resolve)));
    renderForm();
    await userEvent.type(group("Canlı Demo").getByLabelText("Başlık"), "Demo");
    await userEvent.type(group("Canlı Demo").getByLabelText("Adres"), "https://demo.example.com");
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));

    const sent = saveProductLinks.mock.calls[0][0];
    expect(sent.get("product_id")).toBe(PRODUCT_ID);
    expect(sent.get("updated_at")).toBe(V1);
    expect(sent.get("link.live_demo.url")).toBe("https://demo.example.com");

    expect(await screen.findByText("Bağlantılar kaydedildi.")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Canlı Demo kontrol durumu" })).toHaveTextContent(
      "Kontrol ediliyor…",
    );
    expect(checkProductLinks).toHaveBeenCalledWith(PRODUCT_ID);

    finishCheck({
      ok: true,
      data: [{ link_type: "live_demo", check_status: "ok", checked_at: CHECKED_AT }],
    });
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "Canlı Demo kontrol durumu" })).toHaveTextContent(
        /Erişilebilir/,
      ),
    );
  });

  it("sonraki kayıt yeni sürümle gider (koşullu kayıt)", async () => {
    renderForm([DEMO]);
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    await screen.findByText("Bağlantılar kaydedildi.");
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    await waitFor(() => expect(saveProductLinks).toHaveBeenCalledTimes(2));
    expect(saveProductLinks.mock.calls[1][0].get("updated_at")).toBe(V2);
  });

  it("kayıt hatasında mesaj gösterir, girilenler korunur ve tekrar denenebilir (AC-1.2.2-06)", async () => {
    saveProductLinks.mockResolvedValueOnce({
      error: "Bağlantılar şu an kaydedilemedi. Lütfen tekrar deneyin.",
    });
    renderForm([DEMO]);
    await userEvent.clear(group("Canlı Demo").getByLabelText("Başlık"));
    await userEvent.type(group("Canlı Demo").getByLabelText("Başlık"), "Yeni demo");
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/tekrar deneyin/);
    expect(group("Canlı Demo").getByLabelText("Başlık")).toHaveValue("Yeni demo");
    expect(checkProductLinks).not.toHaveBeenCalled();

    const button = screen.getByRole("button", { name: "Bağlantıları kaydet" });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    await waitFor(() => expect(saveProductLinks).toHaveBeenCalledTimes(2));
  });

  it("sunucu alan hatalarını gösterir", async () => {
    saveProductLinks.mockResolvedValueOnce({
      fieldErrors: { "link.live_demo.url": "Geçersiz bağlantı türü." },
    });
    renderForm([DEMO]);
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    expect(await group("Canlı Demo").findByText("Geçersiz bağlantı türü.")).toBeInTheDocument();
  });

  it("satırı kaldır alanları boşaltır (silme)", async () => {
    renderForm([DEMO]);
    await userEvent.click(screen.getByRole("button", { name: "Canlı Demo bağlantısını kaldır" }));
    expect(group("Canlı Demo").getByLabelText("Başlık")).toHaveValue("");
    expect(group("Canlı Demo").getByLabelText("Adres")).toHaveValue("");
  });

  it("Tekrar kontrol et: kayıtlı demo/mağaza bağlantısı varken çalışır", async () => {
    const { unmount } = renderForm();
    expect(screen.getByRole("button", { name: "Tekrar kontrol et" })).toBeDisabled();
    unmount();

    renderForm([DEMO]);
    await userEvent.click(screen.getByRole("button", { name: "Tekrar kontrol et" }));
    expect(checkProductLinks).toHaveBeenCalledWith(PRODUCT_ID);
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "Canlı Demo kontrol durumu" })).toHaveTextContent(
        /Erişilebilir/,
      ),
    );
  });

  it("geçersiz videoda uyarır (AC-1.2.2-04)", async () => {
    renderForm();
    await userEvent.type(
      screen.getByLabelText("YouTube, Loom ya da Vimeo bağlantısı"),
      "https://www.dailymotion.com/video/x7tgad0",
    );
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    expect(screen.getByText(/yalnızca YouTube, Loom ya da Vimeo/)).toBeInTheDocument();
    expect(saveProductLinks).not.toHaveBeenCalled();
  });
});

describe("ProductLinksForm · yayındaki ürün (T-009 · AC-1.2.2-06)", () => {
  const R1 = "2026-12-06T10:00:00.000000+00:00";
  const R2 = "2026-12-06T10:05:00.000000+00:00";
  const renderRevision = (updatedAt: string | null) =>
    render(
      <ProductLinksForm
        productId={PRODUCT_ID}
        updatedAt=""
        options={[...OPTIONS]}
        links={[DEMO]}
        videoUrl={null}
        revision={{ updatedAt }}
      />,
    );

  beforeEach(() => {
    saveProductLinksRevision.mockResolvedValue({
      success: true,
      revision_updated_at: R2,
      hasChanges: true,
      links: [DEMO],
    });
    checkRevisionLinks.mockResolvedValue({
      ok: true,
      data: [{ link_type: "live_demo", check_status: "ok", checked_at: CHECKED_AT }],
    });
  });

  it("revizyona kaydeder, gönderim yolunu söyler ve sonucu saklamadan kontrol eder", async () => {
    renderRevision(null);
    expect(screen.getByText(/incelemesine gider/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));

    const sent = saveProductLinksRevision.mock.calls[0][0];
    expect(sent.get("product_id")).toBe(PRODUCT_ID);
    expect(sent.get("revision_updated_at")).toBe("");
    expect(sent.has("updated_at")).toBe(false);
    expect(saveProductLinks).not.toHaveBeenCalled();

    expect(await screen.findByText(/güncellemeye kaydedildi/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ürün sayfasındaki" })).toHaveAttribute(
      "href",
      `/products/${PRODUCT_ID}`,
    );
    await waitFor(() => expect(checkRevisionLinks).toHaveBeenCalledWith(PRODUCT_ID));
    expect(checkProductLinks).not.toHaveBeenCalled();
  });

  it("sonraki kayıt revizyonun yeni sürümüyle gider", async () => {
    renderRevision(R1);
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    expect(saveProductLinksRevision.mock.calls[0][0].get("revision_updated_at")).toBe(R1);
    await screen.findByText(/güncellemeye kaydedildi/);
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    await waitFor(() => expect(saveProductLinksRevision).toHaveBeenCalledTimes(2));
    expect(saveProductLinksRevision.mock.calls[1][0].get("revision_updated_at")).toBe(R2);
  });

  it("değişiklik kalmadıysa yayındaki sürümle aynı olduğunu söyler", async () => {
    saveProductLinksRevision.mockResolvedValue({
      success: true,
      revision_updated_at: R2,
      hasChanges: false,
      links: [DEMO],
    });
    renderRevision(R1);
    await userEvent.click(screen.getByRole("button", { name: "Bağlantıları kaydet" }));
    expect(await screen.findByText(/yayındaki sürümle aynı/)).toBeInTheDocument();
  });
});
