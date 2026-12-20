import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductStatus } from "@/shared/product-status";
import { fail, ok, type Result } from "@/shared/result";
import { write_draft_backup } from "../draft_backup";
import type { ProductImageView } from "../image-types";
import type { ChecklistLink, SubmitProductState, TeamSummary } from "../submission-checklist";
import type { ProductDraft, ProductFormOptions, SaveDraftState } from "../types";
import { ProductEditPanel } from "./ProductEditPanel";
import { MARKED_FIELD_ERROR } from "./ProductForm";

const saveDraft = vi.fn<(prev: SaveDraftState, fd: FormData) => Promise<SaveDraftState>>();
vi.mock("../actions", () => ({
  saveDraft: (prev: SaveDraftState, fd: FormData) => saveDraft(prev, fd),
}));
// ProductImages'ın görsel action'ları sunucu kodunu içeri aktarır; burada kullanılmaz (T-008).
vi.mock("../image-actions", () => ({ deleteProductImage: vi.fn(), reorderGallery: vi.fn() }));

// jsdom <dialog>.showModal/close desteklemez; yalnızca `open` özniteliğini taklit eder.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
  // jsdom kaydırma yapmaz; kontrol listesinden alana gitme yalnızca odakla doğrulanır.
  Element.prototype.scrollIntoView = function scrollIntoView() {};
});

// Sentetik veri.
const ID = "00000000-0000-4000-8000-0000000000aa";
const V1 = "2026-12-05T10:00:00+00:00";
const V2 = "2026-12-05T10:05:00+00:00";
const OPTIONS: ProductFormOptions = {
  sprints: [],
  categories: [],
  platforms: [],
  sources: [],
  partners: [],
  technologies: [],
  maturity_levels: [],
};

const deleteAction = vi
  .fn<(productId: string, expectedUpdatedAt: string) => Promise<{ error?: string }>>()
  .mockResolvedValue({});

const submitAction =
  vi.fn<(prev: SubmitProductState, fd: FormData) => Promise<SubmitProductState>>();

const EMPTY_VALUES: ProductDraft = {
  name: "Örnek Ürün",
  summary: null,
  description: null,
  category: null,
  platforms: [],
  source: null,
  slug: null,
  partner_id: null,
  sprint_id: null,
  technologies: [],
  maturity: null,
  support_email: null,
};

const COMPLETE_VALUES: ProductDraft = {
  ...EMPTY_VALUES,
  summary: "Sentetik test ürünü için yeterince uzun özet.",
  description: "a".repeat(300),
  category: "education",
  platforms: ["web"],
  source: "other",
  slug: "ornek-urun",
};

const FULL_OPTIONS: ProductFormOptions = {
  ...OPTIONS,
  categories: [{ value: "education", label: "Eğitim" }],
  platforms: [{ value: "web", label: "Web" }],
  sources: [{ value: "other", label: "Diğer" }],
};

const COMPLETE_IMAGES: ProductImageView[] = [
  { id: "c", kind: "cover", position: 0, url: null },
  { id: "g1", kind: "gallery", position: 1, url: null },
  { id: "g2", kind: "gallery", position: 2, url: null },
];

function setup(
  isOwner = true,
  {
    values = EMPTY_VALUES,
    options = OPTIONS,
    images = ok([]) as Result<ProductImageView[]>,
    links = ok([]) as Result<ChecklistLink[]>,
    team = ok({ memberCount: 1, missingRoleCount: 0 }) as Result<TeamSummary>,
    markedFields = [] as string[],
    status = "draft" as ProductStatus,
    draft_owner_id = undefined as string | undefined,
    videoUrl = null as string | null,
  } = {},
) {
  render(
    <ProductEditPanel
      productId={ID}
      draft_owner_id={draft_owner_id}
      status={status}
      isOwner={isOwner}
      options={options}
      hasLiveEligibleLink={false}
      videoUrl={videoUrl}
      images={images}
      links={links}
      team={team}
      markedFields={markedFields}
      deleteAction={deleteAction}
      submitAction={submitAction}
      initial={{ updatedAt: V1, values }}
    />,
  );
}

const completeSetup = (draft_owner_id?: string) =>
  setup(true, {
    values: COMPLETE_VALUES,
    options: FULL_OPTIONS,
    images: ok(COMPLETE_IMAGES),
    links: ok([{ link_type: "live_demo", check_status: "ok" }]),
    draft_owner_id,
  });

const submitButton = () => screen.getByRole("button", { name: "İncelemeye Gönder" });

async function confirmDelete() {
  await userEvent.click(screen.getByRole("button", { name: "Sil" }));
  await userEvent.click(screen.getByRole("button", { name: "Taslağı sil" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("ProductEditPanel", () => {
  it("kayıttan önce silme, sayfa yüklendiğindeki sürümle çağrılır", async () => {
    setup();
    await confirmDelete();
    expect(deleteAction).toHaveBeenCalledExactlyOnceWith(ID, V1);
  });

  it("Taslak Kaydet'ten sonra silme güncel sürümle çağrılır (AC-1.1.4-02)", async () => {
    saveDraft.mockResolvedValueOnce({ success: true, product: { id: ID, updated_at: V2 } });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByText("Taslak kaydedildi.");

    await confirmDelete();
    expect(deleteAction).toHaveBeenCalledExactlyOnceWith(ID, V2);
  });

  it("görseller okunamazsa görsel hatasını gösterir ve taslağı kaydetmeye izin verir", async () => {
    saveDraft.mockResolvedValueOnce({ success: true, product: { id: ID, updated_at: V2 } });
    setup(true, { images: fail("Görseller şu an yüklenemiyor.") });

    expect(screen.getByRole("alert")).toHaveTextContent("Görseller şu an yüklenemiyor.");
    expect(screen.queryByText("Kapak görseli ekleyin.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByText("Taslak kaydedildi.");
  });

  it.each([
    ["bağlantılar", { links: fail("x") }, "Bağlantılar şu an okunamadı"],
    ["ürün ekibi", { team: fail("x") }, "Ürün ekibi şu an okunamadı"],
  ] as const)(
    "%s okunamazsa form ve Taslak Kaydet açık, gönderim kapalıdır (Tech Lead, 8 Ara)",
    async (_name, patch, message) => {
      saveDraft.mockResolvedValueOnce({ success: true, product: { id: ID, updated_at: V2 } });
      setup(true, {
        values: COMPLETE_VALUES,
        options: FULL_OPTIONS,
        images: ok(COMPLETE_IMAGES),
        links: ok([{ link_type: "live_demo", check_status: "ok" }]),
        ...patch,
      });
      expect(screen.getAllByText(new RegExp(message)).length).toBeGreaterThan(0);
      expect(submitButton()).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      await screen.findByText("Taslak kaydedildi.");
    },
  );

  it("Ürün Sahibi değilse Sil düğmesi yoktur, form çalışır", () => {
    setup(false);
    expect(screen.queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Taslak Kaydet" })).toBeInTheDocument();
  });
});

describe("ProductEditPanel · kontrol listesi ve gönderim (T-013, T-014)", () => {
  it("eksik varken gönder butonu pasif ve nedeni yazılı (AC-1.5.1-04, AC-1.5.2-01)", () => {
    setup();
    expect(submitButton()).toBeDisabled();
    expect(
      screen.getAllByText(/tamamlanmadan ürün incelemeye gönderilemez/).length,
    ).toBeGreaterThan(0);
    // Ad ve ürün ekibi tamam; diğer 9 madde eksik.
    expect(screen.getByText(/Gönderim için kontrol listesi · 2\/11 tamam/)).toBeInTheDocument();
  });

  it("liste formdaki o anki değerle güncellenir (AC-1.5.1-02)", async () => {
    setup();
    const summaryItem = () => screen.getByRole("button", { name: "Özet" }).closest("li");
    expect(summaryItem()).toHaveAttribute("data-state", "missing");
    await userEvent.type(screen.getByLabelText(/^Özet/), "kısa");
    expect(summaryItem()).toHaveAttribute("data-state", "invalid");
  });

  it("maddeye tıklanınca alan kırmızı çerçeve ve açıklamayla vurgulanır (AC-1.5.1-03)", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Özet" }));
    const input = screen.getByLabelText(/^Özet/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveFocus();
  });

  describe("sprint maddesi (T-013 · AC-1.5.1-01…03)", () => {
    const SPRINT_OPTIONS: ProductFormOptions = {
      ...FULL_OPTIONS,
      sources: [{ value: "sprint_case", label: "Sprint case" }],
      sprints: [
        {
          id: 3,
          name: "Sprint 3",
          iteration_name: null,
          starts_on: "2026-12-01",
          ends_on: "2026-12-14",
          label: "Sprint 3",
        },
      ],
    };
    const sprintSetup = (sprint_id: number | null) =>
      setup(true, {
        values: { ...COMPLETE_VALUES, source: "sprint_case", sprint_id },
        options: SPRINT_OPTIONS,
        images: ok(COMPLETE_IMAGES),
        links: ok([{ link_type: "live_demo", check_status: "ok" }]),
      });
    // Tamam maddeler düğme değil düz metindir; madde, etiketi "Sprint" olan `li`dir.
    const sprintItem = () =>
      [...document.querySelectorAll("li[data-state]")].find(
        (li) => li.querySelector("div > :first-child")?.textContent === "Sprint",
      ) ?? null;

    it("sprint seçilmemişse madde eksik, gönderim kapalı", () => {
      sprintSetup(null);
      expect(sprintItem()).toHaveAttribute("data-state", "missing");
      expect(submitButton()).toBeDisabled();
    });

    it("kayıtlı sprint sayıyla gelse de madde tamamdır", () => {
      sprintSetup(3);
      expect(sprintItem()).toHaveAttribute("data-state", "done");
      expect(submitButton()).toBeEnabled();
    });

    it("sprint seçilince madde anında tamam olur (AC-1.5.1-02)", async () => {
      sprintSetup(null);
      await userEvent.selectOptions(document.getElementById("sprint")!, "3");
      expect(sprintItem()).toHaveAttribute("data-state", "done");
    });

    it('maddeye tıklanınca id="sprint" alanına gidilir ve vurgulanır (AC-1.5.1-03)', async () => {
      sprintSetup(null);
      await userEvent.click(screen.getByRole("button", { name: "Sprint" }));
      const select = document.getElementById("sprint");
      expect(select).toHaveFocus();
      expect(select).toHaveAttribute("aria-invalid", "true");
    });
  });

  it("ayrı sayfadaki madde bağlantıdır", () => {
    setup();
    expect(
      screen.getByRole("link", { name: "Çalışan demo ya da mağaza bağlantısı" }),
    ).toHaveAttribute("href", `/products/${ID}/links`);
  });

  it("geri çevirmede işaretlenen alan değiştirilene kadar kırmızıdır (AC-1.5.2-04)", async () => {
    setup(true, { markedFields: ["name"] });
    const name = screen.getByLabelText(/^Ad/);
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(MARKED_FIELD_ERROR)).toBeInTheDocument();
    await userEvent.type(name, "x");
    expect(screen.queryByText(MARKED_FIELD_ERROR)).not.toBeInTheDocument();
  });

  it("her şey tamamsa gönderilir; kayıtlı sürüm gider", async () => {
    submitAction.mockResolvedValueOnce({ error: "henüz etkin değil" });
    completeSetup();
    expect(submitButton()).toBeEnabled();
    await userEvent.click(submitButton());
    const fd = submitAction.mock.calls[0][1];
    expect(fd.get("product_id")).toBe(ID);
    expect(fd.get("updated_at")).toBe(V1);
    expect(await screen.findByText("henüz etkin değil")).toBeInTheDocument();
  });

  it("Yayından Kaldırıldı üründe düğme 'Tekrar İncelemeye Gönder'dir ve aynı akışla gönderir (AC-2.5.2-02)", async () => {
    submitAction.mockResolvedValueOnce({ error: "henüz etkin değil" });
    setup(false, {
      status: "unpublished",
      values: COMPLETE_VALUES,
      options: FULL_OPTIONS,
      images: ok(COMPLETE_IMAGES),
      links: ok([{ link_type: "live_demo", check_status: "ok" }]),
    });
    expect(screen.queryByRole("button", { name: "İncelemeye Gönder" })).not.toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Tekrar İncelemeye Gönder" });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(submitAction.mock.calls[0][1].get("product_id")).toBe(ID);
    expect(await screen.findByText("henüz etkin değil")).toBeInTheDocument();
  });

  it("Yayından Kaldırıldı üründe eksik alan varken gönderim kapalıdır", () => {
    setup(false, { status: "unpublished" });
    expect(screen.getByRole("button", { name: "Tekrar İncelemeye Gönder" })).toBeDisabled();
  });

  it("Yayından Kaldırıldı üründe Ürün Sahibi bile Sil düğmesi görmez (AC-1.1.4-01)", () => {
    setup(true, { status: "unpublished" });
    expect(screen.queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
  });

  it("kaydedilmemiş değişiklik varken gönderilemez", async () => {
    completeSetup();
    await userEvent.type(screen.getByLabelText(/^Ad/), "x");
    expect(submitButton()).toBeDisabled();
    expect(screen.getByText(/Göndermeden önce taslağı kaydedin/)).toBeInTheDocument();
  });

  it("geri yüklenen yerel taslağı incelemeye göndermeden önce kayıt bekler", async () => {
    const owner_id = "00000000-0000-4000-8000-000000000031";
    write_draft_backup(owner_id, "eski-sekme", {
      product_id: ID,
      base_updated_at: V1,
      from_new: false,
      saved_at: 1,
      values: { ...COMPLETE_VALUES, name: "Kaydedilmemiş sentetik ad" },
    });
    completeSetup(owner_id);

    expect(await screen.findByText("Kaydedilmemiş değişiklikleriniz geri yüklendi.")).toBeVisible();
    await waitFor(() => expect(submitButton()).toBeDisabled());
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("sunucunun reddettiği maddeler listelenir (AC-1.5.2-02)", async () => {
    submitAction.mockResolvedValueOnce({
      error: "Ürün gönderilemedi",
      failed: [
        { id: "links", label: "Çalışan demo ya da mağaza bağlantısı", message: "Ulaşılamadı" },
      ],
    });
    completeSetup();
    await userEvent.click(submitButton());
    expect(
      await screen.findByText("Çalışan demo ya da mağaza bağlantısı: Ulaşılamadı"),
    ).toBeInTheDocument();
  });

  it("son kontrolde ulaşılamayan bağlantı listede Hatalı olur, gönderim kapanır (Tech Lead, 8 Ara)", async () => {
    submitAction.mockResolvedValueOnce({
      error: "Ürün gönderilemedi",
      failed: [
        { id: "links", label: "Çalışan demo ya da mağaza bağlantısı", message: "Ulaşılamadı" },
      ],
      links: [{ link_type: "live_demo", check_status: "failed" }],
    });
    completeSetup();
    expect(submitButton()).toBeEnabled();
    await userEvent.click(submitButton());

    const linkItem = await screen.findByRole("link", { name: /Çalışan demo ya da mağaza/ });
    expect(linkItem).toHaveAttribute("href", `/products/${ID}/links`);
    expect(linkItem.closest("li")).toHaveAttribute("data-state", "invalid");
    expect(submitButton()).toBeDisabled();
  });

  describe("birime göre zorunlu alanlar (T-157)", () => {
    const UNIT_OPTIONS: ProductFormOptions = {
      ...FULL_OPTIONS,
      categories: [
        { value: "education", label: "Eğitim", unit: "yazilim" },
        { value: "film", label: "Kısa Film", unit: "animasyon" },
      ],
    };
    const unitSetup = (category: string) =>
      setup(true, {
        values: { ...COMPLETE_VALUES, category },
        options: UNIT_OPTIONS,
        images: ok(COMPLETE_IMAGES),
        links: ok([]),
        videoUrl: "https://vimeo.com/123456",
      });
    const linksItem = () => screen.getByText(/^Çalışan demo/).closest("li");

    it("Animasyon'da Platform alanı ve maddesi yok; video bağlantı maddesini karşılar", () => {
      unitSetup("film");
      expect(screen.queryByText(/^Platform/, { selector: "legend" })).not.toBeInTheDocument();
      // Kontrol listesinde Platform maddesi yok.
      expect(linksItem()?.parentElement).not.toHaveTextContent("Platform");
      expect(linksItem()).toHaveTextContent(
        "Çalışan demo, mağaza bağlantısı ya da tanıtım videosu",
      );
      expect(linksItem()).toHaveAttribute("data-state", "done");
      expect(submitButton()).toBeEnabled();
    });

    it("Animasyon'da gizli Platform kayıtlı değeri formla gider (silinmez)", () => {
      unitSetup("film");
      const hidden = document.querySelector<HTMLInputElement>(
        'input[type="hidden"][name="platforms"]',
      );
      expect(hidden?.value).toBe("web");
    });

    it("kategori Yazılım'a dönünce Platform görünür, liste anında Yazılım kuralına geçer", async () => {
      unitSetup("film");
      await userEvent.selectOptions(screen.getByLabelText("Kategori"), "education");
      expect(screen.getByText(/^Platform/, { selector: "legend" })).toBeInTheDocument();
      expect(linksItem()?.parentElement).toHaveTextContent("Platform");
      expect(linksItem()).toHaveTextContent("Çalışan demo ya da mağaza bağlantısı ·");
      expect(linksItem()).toHaveAttribute("data-state", "missing");
    });

    it("kategori Animasyon'a geçince liste anında güncellenir", async () => {
      unitSetup("education");
      expect(linksItem()).toHaveAttribute("data-state", "missing");
      await userEvent.selectOptions(screen.getByLabelText("Kategori"), "film");
      expect(screen.queryByText(/^Platform/, { selector: "legend" })).not.toBeInTheDocument();
      expect(linksItem()).toHaveAttribute("data-state", "done");
    });
  });
});
