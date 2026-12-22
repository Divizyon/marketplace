import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  read_draft_backup,
  read_draft_nav,
  write_draft_backup,
  write_draft_nav,
} from "../draft_backup";
import type { ProductDraft, ProductFormOptions, SaveDraftState } from "../types";
import { PERIOD_TEXT, ProductForm, categoryChoices } from "./ProductForm";

const saveDraft = vi.fn<(prev: SaveDraftState, fd: FormData) => Promise<SaveDraftState>>();
const check_draft_target = vi.fn<(id: string) => Promise<"editable" | "gone" | "unknown">>();
const replace_address = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: replace_address }) }));
vi.mock("../actions", () => ({
  saveDraft: (prev: SaveDraftState, fd: FormData) => saveDraft(prev, fd),
  checkDraftTarget: (id: string) => check_draft_target(id),
}));

// Sayfanın sunucuda ürettiği ürün id'si (sentetik).
const NEW_ID = "00000000-0000-4000-8000-0000000000aa";

// Sentetik seçenekler: gerçek sözlük değerleri koda yazılmaz.
const OPTIONS: ProductFormOptions = {
  sprints: [],
  categories: [{ value: "cat_a", label: "Kategori A" }],
  platforms: [{ value: "plat_a", label: "Platform A" }],
  sources: [{ value: "src_a", label: "Kaynak A" }],
  partners: [{ value: "partner-1", label: "Partner A" }],
  technologies: ["t1", "t2", "t3", "t4", "t5", "t6"].map((v) => ({
    value: v,
    label: v.toUpperCase(),
  })),
  // Sentetik: açıklamalar veritabanında henüz boş olabilir; biri dolu, diğerleri boş.
  maturity_levels: [
    { value: "demo", label: "Demo", description: "Sentetik demo açıklaması." },
    { value: "beta", label: "Beta", description: null },
    { value: "live", label: "Yayında", description: null },
    { value: "discontinued", label: "Durduruldu", description: null },
  ],
};

beforeEach(() => {
  saveDraft.mockReset();
  saveDraft.mockResolvedValue({ success: true });
  replace_address.mockClear();
  check_draft_target.mockReset();
  check_draft_target.mockResolvedValue("editable");
  localStorage.clear();
});

describe("ProductForm", () => {
  it("kategoriler yalnız aktif, birim başlıklarıyla gruplu (T-145)", () => {
    const options: ProductFormOptions = {
      ...OPTIONS,
      categories: [
        { value: "cat_web", label: "Kategori Web", unit: "yazilim", isActive: true },
        { value: "cat_eski", label: "Kategori Eski", unit: "yazilim", isActive: false },
        { value: "cat_video", label: "Kategori Video", unit: "yeni_medya", isActive: true },
      ],
    };
    render(<ProductForm options={options} newProductId={NEW_ID} />);
    const select = screen.getByLabelText("Kategori");
    const groups = [...select.querySelectorAll("optgroup")];
    expect(groups.map((g) => g.label)).toEqual(["Yazılım", "Yeni Medya"]);
    expect(
      within(groups[0])
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Kategori Web"]);
    expect(screen.queryByRole("option", { name: "Kategori Eski" })).toBeNull();
  });

  it("üründe kayıtlı pasif kategori formda değerini korur (T-145)", () => {
    const categories = [
      { value: "cat_web", label: "Web", unit: "yazilim", isActive: true },
      { value: "cat_eski", label: "Eski", unit: "yazilim", isActive: false },
    ];
    expect(categoryChoices(categories, "cat_eski").map((c) => c.value)).toEqual([
      "cat_web",
      "cat_eski",
    ]);
    expect(categoryChoices(categories, "cat_web").map((c) => c.value)).toEqual(["cat_web"]);
  });

  it("seçenekleri prop'tan gösterir (AC-1.1.1-02)", () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    expect(screen.getByRole("option", { name: "Kategori A" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Partner A" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "T6" })).toBeInTheDocument();
  });

  it("etikette sınırı yazar ve kırpılmış uzunluğu anlık sayar (AC-1.1.1-03/04)", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    const name = screen.getByLabelText("Ad (3–60 karakter)");
    expect(screen.getByText("0/60")).toBeInTheDocument();
    await userEvent.type(name, "  Ürün, adı!  ");
    expect(screen.getByText("10/60")).toBeInTheDocument();
  });

  it("azami sınırı yazarken ve yapıştırırken aşmaz (AC-1.1.1-04)", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    const name = screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");

    await userEvent.click(name);
    await userEvent.paste("a".repeat(75));
    expect(name.value).toBe("a".repeat(60));

    await userEvent.type(name, "b");
    expect(name.value).toBe("a".repeat(60));
    expect(screen.getByText("60/60")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Azami karakter sayısına ulaşıldı.");
  });

  it("baştaki boşluk yüzünden son harfi kesmez (sınır kırpılmış metne uygulanır)", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    const name = screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");
    await userEvent.click(name);
    await userEvent.paste(`  ${"a".repeat(59)}z`);
    expect(name.value).toBe(`  ${"a".repeat(59)}z`);
    expect(screen.getByText("60/60")).toBeInTheDocument();
  });

  it("sınırdayken araya yapıştırılan metni kalan yer kadar alır", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    const name = screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");
    await userEvent.click(name);
    await userEvent.paste("a".repeat(58));
    name.setSelectionRange(0, 0);
    await userEvent.paste("XYZ");
    expect(name.value).toBe(`XY${"a".repeat(58)}`);
  });

  it("sayacı her tuşta duyurmaz; odakta aria-describedby ile okunur", () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    const counter = screen.getByText("0/60");
    expect(counter).not.toHaveAttribute("aria-live");
    expect(screen.getByLabelText("Ad (3–60 karakter)")).toHaveAccessibleDescription("0/60");
  });

  describe("açıklama önizlemesi (TS-F1.1-008)", () => {
    async function preview_description(text: string) {
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
      fireEvent.change(screen.getByLabelText("Açıklama (300–3.000 karakter)"), {
        target: { value: text },
      });
      await userEvent.click(screen.getByRole("button", { name: "Önizle" }));
      return screen.getByTestId("description-preview");
    }

    it("Markdown'u vitrinle aynı alt kümeyle biçimlendirir", async () => {
      const preview = await preview_description(
        [
          "# Başlık",
          "**kalın** ve *italik*",
          "- birinci\n- ikinci",
          "`kod`",
          "[Rehber](https://example.com/docs)",
        ].join("\n\n"),
      );
      expect(screen.getByRole("heading", { name: "Başlık", level: 2 })).toBeInTheDocument();
      expect(preview.querySelector("h1")).toBeNull();
      expect(preview.querySelector("strong")).toHaveTextContent("kalın");
      expect(preview.querySelector("em")).toHaveTextContent("italik");
      expect(preview.querySelectorAll("ul > li")).toHaveLength(2);
      expect(preview.querySelector("code")).toHaveTextContent("kod");
      expect(screen.getByRole("link", { name: "Rehber" })).toHaveAttribute(
        "href",
        "https://example.com/docs",
      );
    });

    it("ham HTML, betik ve görsel üretmez; javascript: bağlantısının metnini korur", async () => {
      const preview = await preview_description(
        [
          "<script>alert(1)</script>",
          '<img src="x" onerror="alert(1)">',
          "<b>etiket</b>",
          "![Dış görsel](https://example.com/image.png)",
          "[Tıkla](javascript:alert(1))",
        ].join("\n\n"),
      );
      expect(preview.querySelector("script, img, b, a")).toBeNull();
      expect(preview.innerHTML).not.toMatch(/onerror|javascript:/i);
      expect(preview).toHaveTextContent("Tıkla");
    });

    it("Türkçe karakterleri bozmadan gösterir", async () => {
      const preview = await preview_description("İ ı Ş ğ Ü ö Ç");
      expect(preview).toHaveTextContent("İ ı Ş ğ Ü ö Ç");
    });

    it("boş açıklamada bilgi gösterir", async () => {
      const preview = await preview_description("   ");
      expect(preview).toHaveTextContent("Açıklama boş.");
    });

    it("eski 'henüz gösterilmiyor' notunu göstermez", async () => {
      await preview_description("**kalın**");
      expect(screen.queryByText(/henüz gösterilmiyor/)).toBeNull();
    });

    it("düzenlemeye dönünce yazılan metni korur", async () => {
      const text = "# Başlık\n\n**kalın**";
      await preview_description(text);
      await userEvent.click(screen.getByRole("button", { name: "Düzenlemeye dön" }));
      expect(screen.getByLabelText("Açıklama (300–3.000 karakter)")).toHaveValue(text);
      expect(screen.queryByTestId("description-preview")).toBeNull();
    });
  });

  it("en fazla 5 teknoloji seçtirir", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    for (const label of ["T1", "T2", "T3", "T4", "T5"]) {
      await userEvent.click(screen.getByRole("checkbox", { name: label }));
    }
    expect(screen.getByRole("checkbox", { name: "T6" })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "T1" }));
    expect(screen.getByRole("checkbox", { name: "T6" })).toBeEnabled();
  });

  // Taslak seviyesinde gerçekten dönebilen hatalar: ekranı atlayan istekte liste dışı değer.
  // Gönderim seviyesi (zorunlu/alt sınır) gönderim akışına (T-014) bağlanınca aynı gösterimi kullanır.
  const DRAFT_ERRORS: SaveDraftState = {
    fieldErrors: {
      category: "Listeden geçerli bir kategori seçin.",
      technologies: "Listeden geçerli teknoloji etiketleri seçin.",
      description: "Açıklama en fazla 3000 karakter olabilir.",
    },
  };

  it("alan hatasını kırmızı çerçeve ve mesajla gösterir, yazılanı korur (AC-1.1.1-05)", async () => {
    saveDraft.mockResolvedValue(DRAFT_ERRORS);
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    const name = screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)");
    await userEvent.type(name, "ab");
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));

    const category = screen.getByLabelText("Kategori");
    expect(await screen.findByText("Listeden geçerli bir kategori seçin.")).toBeInTheDocument();
    expect(category).toHaveAttribute("aria-invalid", "true");
    expect(category).toHaveAccessibleDescription("Listeden geçerli bir kategori seçin.");
    const group = screen.getByRole("group", { name: /Teknoloji etiketleri/ });
    expect(group).toHaveAttribute("data-invalid", "true");
    expect(group).not.toHaveAttribute("aria-invalid");
    expect(group).toHaveAccessibleDescription("Listeden geçerli teknoloji etiketleri seçin.");
    expect(name).not.toHaveAttribute("aria-invalid");
    expect(name.value).toBe("ab");
  });

  it("düzeltilen alanın hatasını gizler, diğerlerini korur", async () => {
    saveDraft.mockResolvedValue(DRAFT_ERRORS);
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByText("Listeden geçerli bir kategori seçin.");

    await userEvent.selectOptions(screen.getByLabelText("Kategori"), "cat_a");
    expect(screen.queryByText("Listeden geçerli bir kategori seçin.")).toBeNull();
    expect(screen.getByLabelText("Kategori")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByText("Listeden geçerli teknoloji etiketleri seçin.")).toBeInTheDocument();
  });

  it("önizleme açıkken açıklama hatasını gösterir", async () => {
    saveDraft.mockResolvedValue(DRAFT_ERRORS);
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    await userEvent.click(screen.getByRole("button", { name: "Önizle" }));
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Açıklama en fazla 3000 karakter olabilir.",
    );
  });

  it("form verisini action'a gönderir", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "Ürün");
    await userEvent.click(screen.getByRole("checkbox", { name: "T2" }));
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Taslak kaydedildi.");
    const fd = saveDraft.mock.calls[0][1];
    expect(fd.get("name")).toBe("Ürün");
    expect(fd.getAll("technologies")).toEqual(["t2"]);
    // İlk kayıtta sayfada üretilen id gider, sürüm boştur: sunucu bu id ile yeni ürün oluşturur.
    expect(fd.get("product_id")).toBe(NEW_ID);
    expect(fd.get("updated_at")).toBe("");
  });

  it("ilk kayıttan dönen id ve sürümü sonraki kayda taşır (mükerrer ürün açılmaz) (AC-1.1.1-08)", async () => {
    saveDraft.mockResolvedValueOnce({
      success: true,
      product: { id: "product-1", updated_at: "2026-12-05T10:00:00+00:00" },
    });
    saveDraft.mockResolvedValueOnce({
      success: true,
      product: { id: "product-1", updated_at: "2026-12-05T10:05:00+00:00" },
    });
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    const button = screen.getByRole("button", { name: "Taslak Kaydet" });

    await userEvent.click(button);
    await screen.findByText("Taslak kaydedildi.");
    await userEvent.click(button);
    await screen.findByText("Taslak kaydedildi.");

    const second = saveDraft.mock.calls[1][1];
    expect(second.get("product_id")).toBe("product-1");
    expect(second.get("updated_at")).toBe("2026-12-05T10:00:00+00:00");
  });

  it("kayıt sürerken butonu pasif yapar", async () => {
    let finish: (state: SaveDraftState) => void = () => {};
    saveDraft.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));

    const pending = await screen.findByRole("button", { name: "Kaydediliyor…" });
    expect(pending).toBeDisabled();
    await userEvent.click(pending);
    expect(saveDraft).toHaveBeenCalledOnce();

    finish({ success: true });
    expect(await screen.findByRole("button", { name: "Taslak Kaydet" })).toBeEnabled();
  });

  it("sürüm çakışması mesajını gösterir", async () => {
    saveDraft.mockResolvedValue({ error: "Bu taslak başka bir yerde daha yeni kaydedilmiş." });
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/daha yeni kaydedilmiş/);
  });

  describe("olgunluk seviyesi (US-1.4.1)", () => {
    it("dört seviyeyi tek seçim olarak gösterir; açıklama yalnızca doluysa (AC-1.4.1-01)", async () => {
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
      const radios = screen.getAllByRole("radio");
      expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual([
        "demo",
        "beta",
        "live",
        "discontinued",
      ]);
      expect(screen.getByText("Sentetik demo açıklaması.")).toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "Demo" })).toHaveAccessibleDescription(
        "Sentetik demo açıklaması.",
      );
      expect(screen.getByRole("radio", { name: "Beta" })).not.toHaveAttribute("aria-describedby");

      await userEvent.click(screen.getByRole("radio", { name: "Demo" }));
      await userEvent.click(screen.getByRole("radio", { name: "Beta" }));
      expect(screen.getByRole("radio", { name: "Demo" })).not.toBeChecked();
      expect(screen.getByRole("radio", { name: "Beta" })).toBeChecked();
    });

    it("yeni üründe “Yayında” kilitli ve uyarılı (AC-1.4.1-02)", () => {
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
      const live = screen.getByRole("radio", { name: "Yayında" });
      expect(live).toBeDisabled();
      expect(live).toHaveAccessibleDescription(/bağlantısı olmalı/);
      expect(screen.getByRole("radio", { name: "Beta" })).toBeEnabled();
    });

    it("uygun bağlantı varsa “Yayında” seçilebilir, uyarı gösterilmez", async () => {
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} hasLiveEligibleLink />);
      const live = screen.getByRole("radio", { name: "Yayında" });
      expect(live).toBeEnabled();
      expect(screen.queryByText(/bağlantısı olmalı/)).not.toBeInTheDocument();
      await userEvent.click(live);
      await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      await screen.findByText("Taslak kaydedildi.");
      expect(saveDraft.mock.calls[0][1].get("maturity")).toBe("live");
    });

    it("“Seçimi kaldır” seçimi boşaltır; dört seviye listede kalır", async () => {
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
      expect(screen.queryByRole("button", { name: "Seçimi kaldır" })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("radio", { name: "Beta" }));
      await userEvent.click(screen.getByRole("button", { name: "Seçimi kaldır" }));
      expect(screen.getAllByRole("radio")).toHaveLength(4);
      expect(screen.getAllByRole("radio").some((r) => (r as HTMLInputElement).checked)).toBe(false);
      await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      await screen.findByText("Taslak kaydedildi.");
      expect(saveDraft.mock.calls[0][1].get("maturity")).toBeNull();
    });

    it("sunucunun olgunluk hatasını alanda gösterir", async () => {
      saveDraft.mockResolvedValue({ fieldErrors: { maturity: "Sunucu olgunluk hatası." } });
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
      await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      expect(await screen.findByText("Sunucu olgunluk hatası.")).toBeInTheDocument();
      expect(screen.getByRole("group", { name: /Olgunluk seviyesi/ })).toHaveAttribute(
        "data-invalid",
        "true",
      );
    });
  });

  describe("destek e-postası (US-1.3.2)", () => {
    it("isteğe bağlı alanı herkese açık bilgi notuyla gösterir, sayaç yok (AC-1.3.2-01)", () => {
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
      const email = screen.getByLabelText("Destek e-postası (isteğe bağlı)");
      expect(email).toHaveAttribute("type", "email");
      expect(email).toHaveAccessibleDescription(
        "Ekibin ortak iletişim adresi girilmeli, bu adres herkese açık görünecek.",
      );
      expect(screen.queryByText(/\/254/)).not.toBeInTheDocument();
    });

    it("girilen adresi gönderir; sunucu hatasını alanda gösterir (AC-1.3.2-02)", async () => {
      saveDraft.mockResolvedValue({
        fieldErrors: { support_email: "Geçerli bir e-posta adresi girin (ör. ekip@ornek.com)." },
      });
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
      const email = screen.getByLabelText("Destek e-postası (isteğe bağlı)");
      await userEvent.type(email, "yanlis");
      await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      expect(await screen.findByText(/Geçerli bir e-posta adresi/)).toBeInTheDocument();
      expect(email).toHaveAttribute("aria-invalid", "true");
      expect(saveDraft.mock.calls[0][1].get("support_email")).toBe("yanlis");
    });
  });
});

describe("ProductForm · Sprint alanı (T-001)", () => {
  // Sentetik: alan `sprint_case` koduna bağlı; sprintler sentetik.
  const SPRINT_OPTIONS: ProductFormOptions = {
    ...OPTIONS,
    sources: [
      { value: "src_a", label: "Kaynak A" },
      { value: "sprint_case", label: "Sprint case" },
    ],
    sprints: [
      {
        id: 4,
        name: "Sprint 4",
        iteration_name: "İterasyon 4",
        starts_on: "2026-12-07",
        ends_on: "2026-12-13",
        label: "Sprint 4",
      },
      {
        id: 3,
        name: "Sprint 3",
        iteration_name: "İterasyon 3",
        starts_on: "2026-11-30",
        ends_on: "2026-12-06",
        label: "Sprint 3",
      },
    ],
  };
  const VALUES: ProductDraft = {
    name: "Sentetik Ürün",
    summary: null,
    description: null,
    category: null,
    platforms: [],
    source: "sprint_case",
    slug: null,
    partner_id: null,
    sprint_id: 3,
    technologies: [],
    maturity: null,
    support_email: null,
  };
  const sprintField = () => screen.queryByLabelText("Sprint");

  it("kaynak sprint_case değilken alan görünmez", () => {
    render(<ProductForm options={SPRINT_OPTIONS} newProductId={NEW_ID} />);
    expect(sprintField()).toBeNull();
  });

  it("sprint_case seçilince görünür: id=sprint, name=sprint_id, liste sırasıyla", async () => {
    render(<ProductForm options={SPRINT_OPTIONS} newProductId={NEW_ID} />);
    await userEvent.selectOptions(screen.getByLabelText("Kaynak"), "sprint_case");
    const field = sprintField()!;
    expect(field).toHaveAttribute("id", "sprint");
    expect(field).toHaveAttribute("name", "sprint_id");
    expect(field).toHaveValue("");
    expect(Array.from((field as HTMLSelectElement).options).map((o) => [o.value, o.text])).toEqual([
      ["", "Sprint seçin"],
      ["4", "Sprint 4"],
      ["3", "Sprint 3"],
    ]);
  });

  it("kayıtlı sprint açılışta seçili; kaynak değişince temizlenir", async () => {
    render(
      <ProductForm
        options={SPRINT_OPTIONS}
        newProductId={NEW_ID}
        initial={{ values: VALUES, updatedAt: "2026-12-05T10:00:00+00:00" }}
      />,
    );
    expect(sprintField()).toHaveValue("3");

    await userEvent.selectOptions(screen.getByLabelText("Kaynak"), "src_a");
    expect(sprintField()).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Kaynak"), "sprint_case");
    expect(sprintField()).toHaveValue("");
  });

  it("liste boşsa açıklama gösterilir", async () => {
    render(<ProductForm options={{ ...SPRINT_OPTIONS, sprints: [] }} newProductId={NEW_ID} />);
    await userEvent.selectOptions(screen.getByLabelText("Kaynak"), "sprint_case");
    expect(sprintField()).toHaveAccessibleDescription("Başlamış sprint yok.");
  });

  it("liste okunamazsa hata metni; kayıtlı değer gizli alanla korunur", () => {
    const { container } = render(
      <ProductForm
        options={{ ...SPRINT_OPTIONS, sprints: null }}
        newProductId={NEW_ID}
        initial={{ values: VALUES, updatedAt: "2026-12-05T10:00:00+00:00" }}
      />,
    );
    expect(sprintField()).toBeDisabled();
    expect(sprintField()).toHaveAccessibleDescription("Sprint listesi şu an okunamadı.");
    const hidden = container.querySelector('input[type="hidden"][name="sprint_id"]');
    expect(hidden).toHaveValue("3");
  });

  it("sunucu hatası alanın altında gösterilir", async () => {
    saveDraft.mockResolvedValue({
      fieldErrors: { sprint_id: "Seçilen sprint geçerli değil. Listeden bir sprint seçin." },
    });
    render(
      <ProductForm
        options={SPRINT_OPTIONS}
        newProductId={NEW_ID}
        initial={{ values: VALUES, updatedAt: "2026-12-05T10:00:00+00:00" }}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await waitFor(() =>
      expect(sprintField()).toHaveAccessibleDescription(
        "Seçilen sprint geçerli değil. Listeden bir sprint seçin.",
      ),
    );
    const sent = saveDraft.mock.lastCall?.[1];
    expect(sent?.get("sprint_id")).toBe("3");
  });
});

describe("ProductForm · partner etiketi kaynağa göre (T-001)", () => {
  // Sentetik: kural `partner_project` koduna bağlı; etiket metni sözlükten gelir.
  const PARTNER_OPTIONS: ProductFormOptions = {
    ...OPTIONS,
    sources: [
      { value: "src_a", label: "Kaynak A" },
      { value: "partner_project", label: "Partner projesi" },
    ],
  };
  const HINT = "Kaynak “Partner projesi” seçildiğinde partner zorunludur.";
  const VALUES: ProductDraft = {
    name: "Sentetik Ürün",
    summary: "Sentetik özet",
    description: "Sentetik açıklama",
    category: "cat_a",
    platforms: ["plat_a"],
    source: "partner_project",
    slug: "sentetik-urun",
    partner_id: null,
    sprint_id: null,
    technologies: [],
    maturity: null,
    support_email: null,
  };

  const expectOptional = () => {
    const partner = screen.getByLabelText("Partner (isteğe bağlı)");
    expect(partner).not.toHaveAttribute("aria-required");
    expect(partner).not.toHaveAttribute("aria-describedby");
    expect(partner).not.toBeRequired();
    expect(screen.getByRole("option", { name: "Partner yok" })).toBeInTheDocument();
    expect(screen.queryByText(HINT)).toBeNull();
  };
  const expectRequired = () => {
    const partner = screen.getByLabelText("Partner");
    expect(partner).toHaveAttribute("aria-required", "true");
    // Eksik taslak kaydedilebilmeli: HTML `required` yok.
    expect(partner).not.toHaveAttribute("required");
    expect(partner).toHaveAccessibleDescription(HINT);
    expect(screen.queryByRole("option", { name: "Partner yok" })).toBeNull();
    expect(screen.queryByLabelText("Partner (isteğe bağlı)")).toBeNull();
  };

  it("kaynak seçilmemişken partner isteğe bağlıdır", () => {
    render(<ProductForm options={PARTNER_OPTIONS} newProductId={NEW_ID} />);
    expectOptional();
  });

  it("başka kaynakla açılan formda partner isteğe bağlı kalır ve alan görünür", () => {
    render(
      <ProductForm
        options={PARTNER_OPTIONS}
        newProductId={NEW_ID}
        initial={{ values: { ...VALUES, source: "src_a" }, updatedAt: "2026-12-05T10:00:00+00:00" }}
      />,
    );
    expectOptional();
  });

  it("“Partner projesi” kaynağıyla açılan formda partner zorunlu işaretlenir", () => {
    render(
      <ProductForm
        options={PARTNER_OPTIONS}
        newProductId={NEW_ID}
        initial={{ values: VALUES, updatedAt: "2026-12-05T10:00:00+00:00" }}
      />,
    );
    expectRequired();
  });

  it("kaynak değişince etiket anında güncellenir, seçili partner korunur", async () => {
    render(<ProductForm options={PARTNER_OPTIONS} newProductId={NEW_ID} />);
    await userEvent.selectOptions(screen.getByLabelText("Partner (isteğe bağlı)"), "partner-1");

    await userEvent.selectOptions(screen.getByLabelText("Kaynak"), "partner_project");
    expectRequired();
    expect(screen.getByLabelText("Partner")).toHaveValue("partner-1");

    await userEvent.selectOptions(screen.getByLabelText("Kaynak"), "src_a");
    expect(screen.getByLabelText("Partner (isteğe bağlı)")).toHaveValue("partner-1");
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it("partner hatası ve zorunluluk açıklaması birlikte okunur", () => {
    render(
      <ProductForm
        options={PARTNER_OPTIONS}
        newProductId={NEW_ID}
        initial={{ values: VALUES, updatedAt: "2026-12-05T10:00:00+00:00" }}
        externalErrors={{ partner_id: "Partner seçin." }}
      />,
    );
    const partner = screen.getByLabelText("Partner");
    expect(partner).toHaveAttribute("aria-invalid", "true");
    expect(partner).toHaveAttribute("aria-describedby", "partner_id-error partner_id-hint");
    expect(partner).toHaveAccessibleDescription(`Partner seçin. ${HINT}`);
  });
});

describe("ProductForm · düzenleme (US-1.1.2)", () => {
  const SAVED_AT = "2026-12-05T10:00:00+00:00";
  // Sentetik kayıtlı taslak.
  const VALUES: ProductDraft = {
    name: "Sentetik Ürün",
    summary: "Sentetik özet",
    description: "Sentetik açıklama",
    category: "cat_a",
    platforms: ["plat_a"],
    source: "src_a",
    slug: "sentetik-urun",
    partner_id: "partner-1",
    sprint_id: null,
    technologies: ["t1", "t3"],
    maturity: "beta",
    support_email: "ekip@example.com",
  };
  const renderEdit = () =>
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        initial={{ values: VALUES, updatedAt: SAVED_AT }}
      />,
    );
  const unloadPrevented = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  const owner_id = "00000000-0000-4000-8000-000000000001";
  const recovered_id = "00000000-0000-4000-8000-000000000002";
  const draft_name = () => screen.getByLabelText("Ad (3–60 karakter)");

  it("oturum kaybında formu ve yedeğini korur, yeniden açıldığında geri yükler", async () => {
    saveDraft.mockResolvedValueOnce({
      kind: "session_expired",
      error: "Oturumunuz sona erdi, değişiklikleriniz kaydedilemedi",
    });
    const editor = () => (
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        draft_owner_id={owner_id}
        initial={{ values: VALUES, updatedAt: SAVED_AT }}
      />
    );
    const mounted = render(editor());
    fireEvent.change(draft_name(), { target: { value: "Yedeklenen değer" } });
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    expect(
      await screen.findByText("Oturumunuz sona erdi, değişiklikleriniz kaydedilemedi"),
    ).toBeVisible();
    expect(draft_name()).toHaveValue("Yedeklenen değer");
    expect(read_draft_backup(owner_id, NEW_ID)?.backup.values.name).toBe("Yedeklenen değer");
    expect(screen.queryByText("Taslak kaydedildi.")).not.toBeInTheDocument();

    mounted.unmount();
    render(editor());
    await waitFor(() => expect(draft_name()).toHaveValue("Yedeklenen değer"));
    expect(saveDraft).toHaveBeenCalledOnce();
  });

  it("eski yerel yedeği açık bir kayıt isteği olmadan yeni sunucu sürümünün üzerine yazmaz", async () => {
    write_draft_backup(owner_id, "önceki-sekme", {
      product_id: NEW_ID,
      from_new: false,
      saved_at: 1,
      base_updated_at: "2026-12-04T10:00:00+00:00",
      values: { ...VALUES, name: "Yerel değer", slug: "yerel-adres" },
    });
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        draft_owner_id={owner_id}
        initial={{ values: VALUES, updatedAt: SAVED_AT }}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Taslak Kaydet" })).toBeDisabled(),
    );
    expect(draft_name()).toHaveValue(VALUES.name);

    await userEvent.click(screen.getByRole("button", { name: "Bu cihazdaki sürüm" }));
    expect(draft_name()).toHaveValue("Yerel değer");
    expect(screen.getByLabelText("Sayfa adresi (slug)")).toHaveValue("yerel-adres");
    expect(saveDraft).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    expect(saveDraft.mock.calls[0][1].get("updated_at")).toBe(SAVED_AT);
    expect(saveDraft.mock.calls[0][1].get("name")).toBe("Yerel değer");
  });

  it("sunucu sürümü seçildiğinde yerel yedeği atar ve kayıt isteği göndermez", async () => {
    write_draft_backup(owner_id, "önceki-sekme", {
      product_id: NEW_ID,
      from_new: false,
      saved_at: 1,
      base_updated_at: "2026-12-04T10:00:00+00:00",
      values: { ...VALUES, name: "Yerel değer" },
    });
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        draft_owner_id={owner_id}
        initial={{ values: VALUES, updatedAt: SAVED_AT }}
      />,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Sunucudaki güncel sürüm" }));

    expect(draft_name()).toHaveValue(VALUES.name);
    expect(read_draft_backup(owner_id, NEW_ID)).toBeUndefined();
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("kayıt anındaki sürüm çakışmasında yerel veriyi bekletir ve açık onayda yeni sürümü kullanır", async () => {
    const new_version = "2026-12-05T10:05:00+00:00";
    saveDraft.mockResolvedValueOnce({
      error: "Üzerine yazılmadı.",
      product: { id: NEW_ID, updated_at: SAVED_AT },
      server_draft: {
        version: { id: NEW_ID, updated_at: new_version },
        values: { ...VALUES, name: "Diğer sekme" },
      },
    });
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        draft_owner_id={owner_id}
        initial={{ values: VALUES, updatedAt: SAVED_AT }}
      />,
    );
    fireEvent.change(draft_name(), { target: { value: "Benim düzenlemem" } });
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await userEvent.click(await screen.findByRole("button", { name: "Bu cihazdaki sürüm" }));
    expect(draft_name()).toHaveValue("Benim düzenlemem");
    expect(saveDraft).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    expect(saveDraft.mock.calls[1][1].get("updated_at")).toBe(new_version);
  });

  it("depolama erişilemezken elle kaydetmeye devam eder", async () => {
    const storage = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Depolama kapalı", "SecurityError");
    });
    try {
      saveDraft.mockResolvedValueOnce({
        success: true,
        product: { id: NEW_ID, updated_at: SAVED_AT },
      });
      render(
        <ProductForm
          options={OPTIONS}
          newProductId={NEW_ID}
          draft_owner_id={owner_id}
          initial={{ values: VALUES, updatedAt: SAVED_AT }}
        />,
      );
      fireEvent.change(draft_name(), { target: { value: "Tarayıcıda yedeklenemeyen değer" } });
      await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      expect(await screen.findByText("Taslak kaydedildi.")).toBeVisible();
      expect(saveDraft.mock.calls[0][1].get("name")).toBe("Tarayıcıda yedeklenemeyen değer");
    } finally {
      storage.mockRestore();
    }
  });

  it("uzun yapıştırmada formda kalan kırpılmış değeri yedekler", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} draft_owner_id={owner_id} />);
    await userEvent.click(draft_name());
    await userEvent.paste("a".repeat(75));

    expect(draft_name()).toHaveValue("a".repeat(60));
    expect(read_draft_backup(owner_id)?.backup.values.name).toBe("a".repeat(60));
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("ilk kayıt sürerken girilen değeri yeni ürün adresinde geri yüklenebilir tutar", async () => {
    const first_save = Promise.withResolvers<SaveDraftState>();
    saveDraft.mockReturnValueOnce(first_save.promise);
    const mounted = render(
      <ProductForm options={OPTIONS} newProductId={NEW_ID} draft_owner_id={owner_id} />,
    );
    fireEvent.change(draft_name(), { target: { value: "İlk değer" } });
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    fireEvent.change(draft_name(), { target: { value: "Uçuşta değişen değer" } });
    await act(async () =>
      first_save.resolve({ success: true, product: { id: NEW_ID, updated_at: SAVED_AT } }),
    );
    await waitFor(() => expect(replace_address).toHaveBeenCalledWith(`/products/${NEW_ID}`));
    const calls_before_reopen = saveDraft.mock.calls.length;
    expect(read_draft_backup(owner_id, NEW_ID)?.backup.values.name).toBe("Uçuşta değişen değer");
    expect(read_draft_backup(owner_id, NEW_ID)?.backup.base_updated_at).toBe(SAVED_AT);

    mounted.unmount();
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        draft_owner_id={owner_id}
        initial={{ values: { ...VALUES, name: "İlk değer" }, updatedAt: SAVED_AT }}
      />,
    );
    await waitFor(() => expect(draft_name()).toHaveValue("Uçuşta değişen değer"));
    expect(read_draft_backup(owner_id)).toBeUndefined();
    expect(saveDraft).toHaveBeenCalledTimes(calls_before_reopen);
  });

  it("yeni ürün yedeğinde aynı kimlikle kaydeder ve onaydan sonra düzenleme adresine geçer", async () => {
    write_draft_backup(owner_id, "önceki-sekme", {
      product_id: recovered_id,
      from_new: true,
      saved_at: 1,
      base_updated_at: null,
      values: { ...VALUES, name: "İlk kaydı bekleyen ürün" },
    });
    saveDraft.mockResolvedValueOnce({
      success: true,
      product: { id: recovered_id, updated_at: SAVED_AT },
    });
    const mounted = render(
      <ProductForm options={OPTIONS} newProductId={NEW_ID} draft_owner_id={owner_id} />,
    );
    await waitFor(() => expect(draft_name()).toHaveValue("İlk kaydı bekleyen ürün"));
    expect(saveDraft).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));

    expect(saveDraft.mock.calls[0][1].get("product_id")).toBe(recovered_id);
    await waitFor(() => expect(replace_address).toHaveBeenCalledWith(`/products/${recovered_id}`));
    expect(read_draft_nav(owner_id)?.product_id).toBe(recovered_id);
    expect(read_draft_backup(owner_id)).toBeUndefined();
    mounted.unmount();
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={recovered_id}
        draft_owner_id={owner_id}
        initial={{ values: { ...VALUES, name: "Sunucudaki doğrulanmış ad" }, updatedAt: SAVED_AT }}
      />,
    );
    expect(draft_name()).toHaveValue("Sunucudaki doğrulanmış ad");
    await waitFor(() => expect(read_draft_backup(owner_id)).toBeUndefined());
  });

  it("iki sekme: ilk kayıt yönlendirme kaydı bıraksa da diğer sekmenin eski yedeği seçime sunulur", async () => {
    write_draft_backup(owner_id, "sekme-b", {
      product_id: recovered_id,
      from_new: false,
      saved_at: 1,
      base_updated_at: "2026-12-05T09:00:00+00:00",
      values: { ...VALUES, name: "B sekmesinin yedeği" },
    });
    write_draft_nav(owner_id, recovered_id); // A ilk kaydı yaptı; kayıt B'nin yedeğinden daha yeni.
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={recovered_id}
        draft_owner_id={owner_id}
        initial={{ values: VALUES, updatedAt: SAVED_AT }}
      />,
    );

    expect(await screen.findByRole("group", { name: "Taslak sürümünü seçin" })).toBeVisible();
    expect(read_draft_nav(owner_id)).toBeUndefined();
    await userEvent.click(screen.getByRole("button", { name: "Bu cihazdaki sürüm" }));
    expect(draft_name()).toHaveValue("B sekmesinin yedeği");
  });

  it("hedef düzenlenemiyorsa yönlendirme kaydı silinir, form boş açılır ve eski adrese dönülmez", async () => {
    write_draft_nav(owner_id, recovered_id);
    check_draft_target.mockResolvedValue("gone"); // silinmiş, erişim yok ya da pending_review/published
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} draft_owner_id={owner_id} />);

    await waitFor(() => expect(read_draft_nav(owner_id)).toBeUndefined());
    expect(check_draft_target).toHaveBeenCalledWith(recovered_id);
    expect(replace_address).not.toHaveBeenCalled();
    expect(draft_name()).toBeEnabled();
    expect(draft_name()).toHaveValue("");
  });

  describe("hedef düzenlenemiyorken gerçek yedek", () => {
    const orphan_values = { ...VALUES, name: "Hedefi kilitlenen ürün" };
    const put_backup = (editor = "önceki-sekme") =>
      write_draft_backup(owner_id, editor, {
        product_id: recovered_id,
        from_new: true,
        saved_at: 1,
        base_updated_at: SAVED_AT,
        values: orphan_values,
      });
    const open_new = () =>
      render(<ProductForm options={OPTIONS} newProductId={NEW_ID} draft_owner_id={owner_id} />);

    it.each(["gone"] as const)(
      "hedef kilitli, silinmiş ya da erişilemez (%s): yönlendirme yok, nav silinir, yedek durur ve bilgi çıkar",
      async (target) => {
        put_backup();
        write_draft_nav(owner_id, recovered_id);
        check_draft_target.mockResolvedValue(target);
        open_new();

        const group = await screen.findByRole("group", { name: "Kaydedilmemiş yedek" });
        expect(group).toHaveTextContent(
          "Bu ürün artık düzenlenemiyor; kaydedilmemiş değişiklikleriniz bu cihazda saklanıyor",
        );
        expect(read_draft_nav(owner_id)).toBeUndefined();
        expect(read_draft_backup(owner_id)?.backup.values.name).toBe("Hedefi kilitlenen ürün");
        expect(replace_address).not.toHaveBeenCalled();
        expect(draft_name()).toHaveValue("");
      },
    );

    it("yalnız gerçek yedek varken de (nav yok) yedek silinmez", async () => {
      put_backup();
      check_draft_target.mockResolvedValue("gone");
      open_new();
      await screen.findByRole("group", { name: "Kaydedilmemiş yedek" });
      expect(read_draft_backup(owner_id)).toBeDefined();
      expect(replace_address).not.toHaveBeenCalled();
    });

    it("boş formda yazmak korunan yedeği silmez", async () => {
      put_backup();
      check_draft_target.mockResolvedValue("gone");
      open_new();
      await screen.findByRole("group", { name: "Kaydedilmemiş yedek" });
      await userEvent.type(draft_name(), "Yeni");
      expect(
        localStorage.getItem(`marketplace:draft:v1:${owner_id}:${recovered_id}:önceki-sekme`),
      ).not.toBeNull();
    });

    it("iki sekme: A yönlendirme kaydı yazarken B'nin yerel yedeği korunur", async () => {
      put_backup("sekme-b");
      write_draft_nav(owner_id, recovered_id); // A ilk kaydı yaptı
      check_draft_target.mockResolvedValue("gone"); // hedef bu arada incelemeye geçti
      open_new();
      await screen.findByRole("group", { name: "Kaydedilmemiş yedek" });
      expect(read_draft_nav(owner_id)).toBeUndefined();
      expect(read_draft_backup(owner_id)?.backup.values.name).toBe("Hedefi kilitlenen ürün");
    });

    it("yalnız nav kaydı varsa uyarı çıkmaz", async () => {
      write_draft_nav(owner_id, recovered_id);
      check_draft_target.mockResolvedValue("gone");
      open_new();
      await waitFor(() => expect(read_draft_nav(owner_id)).toBeUndefined());
      expect(screen.queryByRole("group", { name: "Kaydedilmemiş yedek" })).toBeNull();
    });

    it("'Yedeği sil' açıkça vazgeçmektir: yedek silinir", async () => {
      put_backup();
      check_draft_target.mockResolvedValue("gone");
      open_new();
      await screen.findByRole("group", { name: "Kaydedilmemiş yedek" });
      await userEvent.click(screen.getByRole("button", { name: "Yedeği sil" }));
      expect(read_draft_backup(owner_id)).toBeUndefined();
      expect(screen.queryByRole("group", { name: "Kaydedilmemiş yedek" })).toBeNull();
    });

    it("'Yeni forma aktar' değerleri yeni forma yükler ve yedeği yeni kayda dönüştürür", async () => {
      put_backup();
      check_draft_target.mockResolvedValue("gone");
      open_new();
      await screen.findByRole("group", { name: "Kaydedilmemiş yedek" });
      await userEvent.click(screen.getByRole("button", { name: "Yeni forma aktar" }));
      expect(draft_name()).toHaveValue("Hedefi kilitlenen ürün");
      const kept = read_draft_backup(owner_id);
      expect(kept?.backup.product_id).toBe(NEW_ID);
      expect(kept?.backup.values.name).toBe("Hedefi kilitlenen ürün");
      expect(screen.queryByRole("group", { name: "Kaydedilmemiş yedek" })).toBeNull();
    });
  });

  it("yönlendirme kaydı tek kullanımlıktır: düzenleme ekranı açılınca silinir, sonraki yeni ürün ziyaretinde yönlendirme olmaz", async () => {
    write_draft_nav(owner_id, recovered_id);
    const first = render(
      <ProductForm options={OPTIONS} newProductId={NEW_ID} draft_owner_id={owner_id} />,
    );
    await waitFor(() => expect(replace_address).toHaveBeenCalledWith(`/products/${recovered_id}`));
    expect(read_draft_nav(owner_id)?.product_id).toBe(recovered_id); // düzenleme ekranı açılana dek durur
    first.unmount();

    const edit = render(
      <ProductForm
        options={OPTIONS}
        newProductId={recovered_id}
        draft_owner_id={owner_id}
        initial={{ values: VALUES, updatedAt: SAVED_AT }}
      />,
    );
    await waitFor(() => expect(read_draft_nav(owner_id)).toBeUndefined());
    edit.unmount();

    replace_address.mockClear();
    check_draft_target.mockClear();
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} draft_owner_id={owner_id} />);
    await act(async () => {});
    expect(replace_address).not.toHaveBeenCalled();
    expect(check_draft_target).not.toHaveBeenCalled();
    expect(draft_name()).toBeEnabled();
  });

  it("kayıtlı bilgilerle dolu açılır (AC-1.1.2-01)", () => {
    renderEdit();
    expect(screen.getByLabelText<HTMLInputElement>("Ad (3–60 karakter)").value).toBe(VALUES.name);
    expect(screen.getByLabelText<HTMLSelectElement>("Kategori").value).toBe("cat_a");
    expect(screen.getByLabelText<HTMLInputElement>("Sayfa adresi (slug)").value).toBe(
      "sentetik-urun",
    );
    expect(screen.getByLabelText<HTMLInputElement>("Destek e-postası (isteğe bağlı)").value).toBe(
      "ekip@example.com",
    );
    expect(screen.getByRole("checkbox", { name: "T1" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "T2" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Beta" })).toBeChecked();
    expect(screen.getByText(/Son güncelleme:/)).toBeInTheDocument();
  });

  it("kaydedilmiş sürümü ve alanları action'a gönderir (AC-1.1.2-06/07)", async () => {
    renderEdit();
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByText("Taslak kaydedildi.");

    const sent = saveDraft.mock.calls[0][1];
    expect(sent.get("product_id")).toBe(NEW_ID);
    expect(sent.get("updated_at")).toBe(SAVED_AT);
    expect(sent.get("name")).toBe(VALUES.name);
    expect(sent.get("category")).toBe("cat_a");
    expect(sent.getAll("technologies")).toEqual(["t1", "t3"]);
  });

  it("değişiklik yokken çıkışta uyarmaz, değişiklikten sonra uyarır (AC-1.1.2-07)", async () => {
    renderEdit();
    expect(unloadPrevented()).toBe(false);
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "x");
    expect(unloadPrevented()).toBe(true);
  });

  it("başarılı kayıttan sonra uyarmaz; başarısız kayıtta uyarı sürer", async () => {
    saveDraft.mockResolvedValueOnce({ error: "Kaydedilemedi." });
    saveDraft.mockResolvedValueOnce({
      success: true,
      product: { id: NEW_ID, updated_at: "2026-12-05T10:05:00+00:00" },
    });
    renderEdit();
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "x");
    const button = screen.getByRole("button", { name: "Taslak Kaydet" });

    await userEvent.click(button);
    await screen.findByText("Kaydedilemedi.");
    expect(unloadPrevented()).toBe(true);

    await userEvent.click(button);
    await screen.findByText("Taslak kaydedildi.");
    expect(unloadPrevented()).toBe(false);
  });

  it("kayıt beklerken yapılan düzenleme, eski isteğin başarısıyla kaydedilmiş sayılmaz", async () => {
    let finish: (state: SaveDraftState) => void = () => {};
    saveDraft.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const follow_up = Promise.withResolvers<SaveDraftState>();
    saveDraft.mockReturnValueOnce(follow_up.promise);
    renderEdit();
    const name = screen.getByLabelText("Ad (3–60 karakter)");
    await userEvent.type(name, "x");
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByRole("button", { name: "Kaydediliyor…" });

    await userEvent.type(name, "y");
    await act(async () =>
      finish({ success: true, product: { id: NEW_ID, updated_at: "2026-12-05T10:05:00+00:00" } }),
    );

    // Eski isteğin başarısı değişikliği kapatmaz; otomatik kayıt sürümü son yanıttan alır.
    expect(unloadPrevented()).toBe(true);
    expect(screen.queryByText("Taslak kaydedildi.")).not.toBeInTheDocument();
    await act(async () =>
      follow_up.resolve({
        success: true,
        product: { id: NEW_ID, updated_at: "2026-12-05T10:10:00+00:00" },
      }),
    );
    await screen.findByText("Taslak kaydedildi.");
    expect(saveDraft.mock.calls[1][1].get("updated_at")).toBe("2026-12-05T10:05:00+00:00");
    expect(unloadPrevented()).toBe(false);
  });

  it("kayıt beklerken düzenleme yoksa başarıdan sonra uyarmaz", async () => {
    let finish: (state: SaveDraftState) => void = () => {};
    saveDraft.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    renderEdit();
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByRole("button", { name: "Kaydediliyor…" });
    expect(unloadPrevented()).toBe(true);

    finish({ success: true, product: { id: NEW_ID, updated_at: "2026-12-05T10:05:00+00:00" } });
    await screen.findByText("Taslak kaydedildi.");
    expect(unloadPrevented()).toBe(false);
  });

  it("yeni ürün formunda çıkış uyarısı çıkmaz", async () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "abc");
    expect(unloadPrevented()).toBe(false);
  });

  it.each(["yeni", "mevcut"])(
    "%s üründe düzenleme üç saniye sonra otomatik kaydeder",
    async (kind) => {
      vi.useFakeTimers();
      try {
        if (kind === "mevcut") renderEdit();
        else render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);

        fireEvent.change(screen.getByLabelText("Ad (3–60 karakter)"), {
          target: { value: "Bekleyen taslak" },
        });
        await act(async () => vi.advanceTimersByTimeAsync(2900));
        expect(saveDraft).not.toHaveBeenCalled();
        await act(async () => vi.advanceTimersByTimeAsync(200));
        expect(saveDraft).toHaveBeenCalledOnce();
        expect(saveDraft.mock.calls[0][1].get("name")).toBe("Bekleyen taslak");
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("çevrimdışı elle kayıtta alanları korur ve bağlantı dönünce bir kez dener", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      renderEdit();
      const name = screen.getByLabelText("Ad (3–60 karakter)");
      fireEvent.change(name, { target: { value: "Bağlantı bekleyen taslak" } });
      await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));

      expect(screen.getByRole("alert")).toHaveTextContent("Taslak kaydedilemedi.");
      expect(screen.getByRole("button", { name: "Tekrar dene" })).toBeEnabled();
      expect(screen.queryByText("Taslak kaydedildi.")).not.toBeInTheDocument();
      expect(saveDraft).not.toHaveBeenCalled();
      expect(name).toHaveValue("Bağlantı bekleyen taslak");
      expect(unloadPrevented()).toBe(true);

      online.mockReturnValue(true);
      await act(async () => window.dispatchEvent(new Event("online")));
      expect(await screen.findByText("Taslak kaydedildi.")).toBeInTheDocument();
      expect(saveDraft).toHaveBeenCalledOnce();
      expect(saveDraft.mock.calls[0][1].get("name")).toBe("Bağlantı bekleyen taslak");
      expect(unloadPrevented()).toBe(false);
    } finally {
      online.mockRestore();
    }
  });

  it("uçuşta değişen değer için önceki kaydı başarılı göstermez ve çıkış uyarısını korur", async () => {
    const first = Promise.withResolvers<SaveDraftState>();
    const follow_up = Promise.withResolvers<SaveDraftState>();
    saveDraft.mockReturnValueOnce(first.promise).mockReturnValueOnce(follow_up.promise);
    renderEdit();
    const name = screen.getByLabelText("Ad (3–60 karakter)");
    fireEvent.change(name, { target: { value: "Gönderilen değer" } });
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    fireEvent.change(name, { target: { value: "Son girilen değer" } });

    const newVersion = "2026-12-05T10:05:00+00:00";
    await act(async () =>
      first.resolve({ success: true, product: { id: NEW_ID, updated_at: newVersion } }),
    );
    expect(screen.queryByText("Taslak kaydedildi.")).not.toBeInTheDocument();
    expect(unloadPrevented()).toBe(true);

    // Aradaki değişikliği otomatik kayıt, dönen sürümle hemen gönderir.
    await act(async () =>
      follow_up.resolve({
        success: true,
        product: { id: NEW_ID, updated_at: "2026-12-05T10:06:00+00:00" },
      }),
    );
    expect(await screen.findByText("Taslak kaydedildi.")).toBeInTheDocument();
    expect(saveDraft.mock.calls[1][1].get("updated_at")).toBe(newVersion);
    expect(saveDraft.mock.calls[1][1].get("name")).toBe("Son girilen değer");
  });

  describe("otomatik kayıt (AC-1.6.1-01…05)", () => {
    const NEWER = "2026-12-05T10:05:00+00:00";
    const OLD_BACKUP = {
      product_id: NEW_ID,
      from_new: false,
      saved_at: 1,
      base_updated_at: "2026-12-04T10:00:00+00:00",
    };
    const edit_name = (value: string) => fireEvent.change(draft_name(), { target: { value } });
    const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
    // Açılıştaki yedek okuması mikro-görevde biter; kullanıcı ondan sonra yazar.
    const mount = async () => {
      render(
        <ProductForm
          options={OPTIONS}
          newProductId={NEW_ID}
          draft_owner_id={owner_id}
          initial={{ values: VALUES, updatedAt: SAVED_AT }}
        />,
      );
      await wait(0);
    };

    // queueMicrotask gerçek kalmalı: yedek okuma açılışta onunla çalışır.
    beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
    afterEach(() => vi.useRealTimers());

    it("elle kayıt çakışırsa yeniden açılan form cihazdaki alanları geri yükler", async () => {
      const version = { id: NEW_ID, updated_at: SAVED_AT };
      const server_values: ProductDraft = {
        name: null,
        summary: null,
        description: null,
        category: "cat_a",
        source: null,
        platforms: [],
        technologies: [],
        partner_id: null,
        sprint_id: null,
        slug: null,
        maturity: null,
        support_email: null,
      };
      saveDraft.mockResolvedValueOnce({
        error: "Bu ürün başka bir yerde daha yeni kaydedilmiş. Üzerine yazılmadı.",
        server_draft: { version, values: server_values },
      });
      const props = { options: OPTIONS, newProductId: NEW_ID, draft_owner_id: owner_id };
      const new_form = render(<ProductForm {...props} />);
      await wait(0);
      edit_name("Cihazdaki ad");
      fireEvent.change(screen.getByLabelText(/^Özet \(/), { target: { value: "Cihazdaki özet" } });
      fireEvent.change(screen.getByLabelText(/^Açıklama \(/), {
        target: { value: "Cihazdaki açıklama" },
      });
      fireEvent.click(screen.getByLabelText("Platform A"));
      fireEvent.change(screen.getByLabelText("Kategori"), { target: { value: "cat_a" } });
      fireEvent.change(screen.getByLabelText("Kaynak"), { target: { value: "src_a" } });
      fireEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      await wait(0);
      expect(saveDraft).toHaveBeenCalledOnce();
      expect(screen.getByRole("group", { name: "Taslak sürümünü seçin" })).toBeVisible();
      expect(draft_name()).toHaveValue("Cihazdaki ad");

      new_form.unmount();
      render(<ProductForm {...props} initial={{ values: server_values, updatedAt: SAVED_AT }} />);
      await wait(0);
      expect(draft_name()).toHaveValue("");
      expect(screen.getByLabelText("Kategori")).toHaveValue("cat_a");
      fireEvent.click(screen.getByRole("button", { name: "Bu cihazdaki sürüm" }));
      expect(draft_name()).toHaveValue("Cihazdaki ad");
      expect(screen.getByLabelText(/^Özet \(/)).toHaveValue("Cihazdaki özet");
      expect(screen.getByLabelText(/^Açıklama \(/)).toHaveValue("Cihazdaki açıklama");
      expect(screen.getByLabelText("Kategori")).toHaveValue("cat_a");
      expect(screen.getByLabelText("Kaynak")).toHaveValue("src_a");
      expect(screen.getByLabelText("Platform A")).toBeChecked();
      expect(saveDraft).toHaveBeenCalledOnce();
    });

    it("değişiklikten sonra kaydeder; kaydederken ve sonra durumu gösterir", async () => {
      const saving = Promise.withResolvers<SaveDraftState>();
      saveDraft.mockReturnValueOnce(saving.promise);
      await mount();
      edit_name("Otomatik kaydedilen");
      await wait(3100);
      expect(saveDraft).toHaveBeenCalledOnce();
      expect(screen.getAllByText("Kaydediliyor…").length).toBeGreaterThan(0);

      await act(async () =>
        saving.resolve({ success: true, product: { id: NEW_ID, updated_at: NEWER } }),
      );
      expect(screen.getByText("Taslak kaydedildi.")).toBeInTheDocument();
    });

    it.each([false, true])(
      "yeni üründe ad yazılınca ilk taslak oluşur (adsız yedek geri yüklendi: %s) (T-165)",
      async (restored) => {
        const props = { options: OPTIONS, newProductId: NEW_ID, draft_owner_id: owner_id };
        if (restored) {
          const earlier = render(<ProductForm {...props} />);
          await wait(0);
          fireEvent.change(screen.getByLabelText("Kategori"), { target: { value: "cat_a" } });
          await wait(3100);
          earlier.unmount();
        }
        render(<ProductForm {...props} />);
        await wait(0);
        expect(saveDraft).not.toHaveBeenCalled();
        edit_name("QA T-165 Test");
        await wait(3100);
        expect(saveDraft).toHaveBeenCalledOnce();
        expect(saveDraft.mock.calls[0][1].get("name")).toBe("QA T-165 Test");
      },
    );

    it("çevrimdışıyken kaydetmez, başarı göstermez ve bağlantı dönünce kaydeder", async () => {
      const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      await mount();
      edit_name("Çevrimdışı değer");
      await wait(3100);
      expect(saveDraft).not.toHaveBeenCalled();
      expect(screen.queryByText("Taslak kaydedildi.")).not.toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("Taslak kaydedilemedi.");

      online.mockReturnValue(true);
      await act(async () => window.dispatchEvent(new Event("online")));
      expect(saveDraft).toHaveBeenCalledOnce();
      online.mockRestore();
    });

    it("sunucu sürümü yeniyse yerel yedeği sormadan geri yüklemez ve otomatik kaydetmez", async () => {
      write_draft_backup(owner_id, "önceki-sekme", {
        ...OLD_BACKUP,
        values: { ...VALUES, name: "Çevrimdışı yazılan" },
      });
      await mount();
      await wait(0);
      expect(screen.getByRole("group", { name: "Taslak sürümünü seçin" })).toBeInTheDocument();
      expect(draft_name()).toHaveValue(VALUES.name);

      edit_name("Diyalog açıkken yazılan");
      await wait(5000);
      expect(saveDraft).not.toHaveBeenCalled();
    });

    it("otomatik kayıtta çıkan daha yeni sürüm üzerine yazılmaz; cihazdaki sürüm seçilince yeni sürümle devam eder", async () => {
      saveDraft.mockResolvedValueOnce({
        error: "Üzerine yazılmadı.",
        product: { id: NEW_ID, updated_at: SAVED_AT },
        server_draft: {
          version: { id: NEW_ID, updated_at: NEWER },
          values: { ...VALUES, name: "Diğer sekme" },
        },
      });
      await mount();
      edit_name("Benim düzenlemem");
      await wait(3100);
      expect(screen.getByRole("group", { name: "Taslak sürümünü seçin" })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Bu cihazdaki sürüm" }));
      expect(draft_name()).toHaveValue("Benim düzenlemem");
      await wait(5000);
      expect(saveDraft).toHaveBeenCalledOnce();

      fireEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
      await wait(0);
      expect(saveDraft.mock.calls[1][1].get("updated_at")).toBe(NEWER);
      expect(saveDraft.mock.calls[1][1].get("name")).toBe("Benim düzenlemem");
    });

    it("otomatik kayıtta çıkan daha yeni sürümde sunucudakini seçmek yerel taslağı siler", async () => {
      saveDraft.mockResolvedValueOnce({
        error: "Üzerine yazılmadı.",
        product: { id: NEW_ID, updated_at: SAVED_AT },
        server_draft: {
          version: { id: NEW_ID, updated_at: NEWER },
          values: { ...VALUES, name: "Diğer sekme" },
        },
      });
      await mount();
      edit_name("Benim düzenlemem");
      await wait(3100);
      fireEvent.click(screen.getByRole("button", { name: "Sunucudaki güncel sürüm" }));
      expect(draft_name()).toHaveValue("Diğer sekme");
      expect(read_draft_backup(owner_id, NEW_ID)).toBeUndefined();
      await wait(5000);
      expect(saveDraft).toHaveBeenCalledOnce();
    });

    it("sunucu sürümü yerel yedeğin tabanıyla aynıysa sormadan geri yükler", async () => {
      write_draft_backup(owner_id, "önceki-sekme", {
        ...OLD_BACKUP,
        base_updated_at: SAVED_AT,
        values: { ...VALUES, name: "Yarım kalan" },
      });
      await mount();
      await wait(0);
      expect(draft_name()).toHaveValue("Yarım kalan");
      expect(screen.queryByRole("group", { name: "Taslak sürümünü seçin" })).toBeNull();
    });

    it("geri yüklenen yedekteki kaynağa göre partner etiketini günceller (T-001)", async () => {
      write_draft_backup(owner_id, "önceki-sekme", {
        ...OLD_BACKUP,
        base_updated_at: SAVED_AT,
        values: { ...VALUES, source: "partner_project", partner_id: null },
      });
      await mount();
      await wait(0);
      expect(screen.getByLabelText("Partner")).toHaveAttribute("aria-required", "true");
      expect(screen.queryByLabelText("Partner (isteğe bağlı)")).toBeNull();
    });
  });
});

describe("ProductForm · onSaved", () => {
  const V2 = { id: NEW_ID, updated_at: "2026-12-05T10:05:00+00:00" };
  const renderWith = (onSaved: (v: { id: string; updated_at: string }) => void) =>
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        initial={{
          updatedAt: "2026-12-05T10:00:00+00:00",
          values: {
            name: "Sentetik Ürün",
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
          },
        }}
        onSaved={onSaved}
      />,
    );

  it("başarılı kayıtta yeni sürümü bildirir; öncesinde çağrılmaz", async () => {
    saveDraft.mockResolvedValueOnce({ success: true, product: V2 });
    const onSaved = vi.fn();
    renderWith(onSaved);
    expect(onSaved).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByText("Taslak kaydedildi.");
    expect(onSaved).toHaveBeenCalledWith(V2);
  });

  it("başarısız kayıtta bildirmez", async () => {
    saveDraft.mockResolvedValueOnce({ error: "Kaydedilemedi.", product: V2 });
    const onSaved = vi.fn();
    renderWith(onSaved);

    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByText("Kaydedilemedi.");
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("ProductForm · görsel yüklenirken (T-007 · AC-1.2.1-04)", () => {
  it("yükleme bitmeden kaydettirmez: buton pasif, açıklama görünür, Enter de göndermez", async () => {
    const { rerender } = render(
      <ProductForm options={OPTIONS} newProductId={NEW_ID} saveBlocked />,
    );
    const button = screen.getByRole("button", { name: "Taslak Kaydet" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/Görseller yüklenirken kaydedilemez/);

    fireEvent.submit(button.closest("form")!);
    expect(saveDraft).not.toHaveBeenCalled();

    rerender(<ProductForm options={OPTIONS} newProductId={NEW_ID} saveBlocked={false} />);
    expect(screen.getByRole("button", { name: "Taslak Kaydet" })).toBeEnabled();
    expect(screen.queryByText(/Görseller yüklenirken kaydedilemez/)).toBeNull();
  });
});

describe("ProductForm · Dönem (T-092 · US-6.3.1)", () => {
  it("dönem verilmezse alanı çizmez", () => {
    render(<ProductForm options={OPTIONS} newProductId={NEW_ID} />);
    expect(screen.queryByLabelText("Dönem")).toBeNull();
  });

  it("yeni üründe Güncel Dönem salt okunur görünür ve formla gönderilmez (AC-6.3.1-01)", async () => {
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        period={{ kind: "new", current: "2026 Güz" }}
      />,
    );
    const field = screen.getByLabelText<HTMLInputElement>("Dönem");
    expect(field).toHaveValue("2026 Güz");
    expect(field).toHaveAttribute("readonly");
    expect(field).not.toHaveAttribute("name");
    expect(field).toHaveAccessibleDescription(PERIOD_TEXT.newHint);

    await userEvent.type(field, "x");
    expect(field).toHaveValue("2026 Güz");

    await userEvent.type(screen.getByLabelText("Ad (3–60 karakter)"), "Ürün");
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await waitFor(() => expect(saveDraft).toHaveBeenCalled());
    const sent = saveDraft.mock.calls[0][1];
    expect([...sent.keys()].some((key) => key.includes("period"))).toBe(false);
  });

  it("bugüne denk gelen dönem yoksa 'Atanmadı' ve Program Ekibi notu (AC-6.3.1-02)", () => {
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        period={{ kind: "new", current: null }}
      />,
    );
    const field = screen.getByLabelText("Dönem");
    expect(field).toHaveValue(PERIOD_TEXT.unassigned);
    expect(field).toHaveAccessibleDescription(PERIOD_TEXT.newNoCurrentHint);
  });

  it("kayıtlı üründe atanmış dönem adı, ekip değiştiremez notuyla", () => {
    render(
      <ProductForm
        options={OPTIONS}
        newProductId={NEW_ID}
        period={{ kind: "assigned", name: "2025 Bahar" }}
      />,
    );
    const field = screen.getByLabelText("Dönem");
    expect(field).toHaveValue("2025 Bahar");
    expect(field).toHaveAccessibleDescription(PERIOD_TEXT.assignedHint);
  });

  it("dönemsiz kayıtlı ürün 'Atanmadı'; okuma hatası hata metniyle", () => {
    const { rerender } = render(
      <ProductForm options={OPTIONS} newProductId={NEW_ID} period={{ kind: "unassigned" }} />,
    );
    expect(screen.getByLabelText("Dönem")).toHaveValue(PERIOD_TEXT.unassigned);
    expect(screen.getByLabelText("Dönem")).toHaveAccessibleDescription(PERIOD_TEXT.unassignedHint);

    rerender(<ProductForm options={OPTIONS} newProductId={NEW_ID} period={{ kind: "error" }} />);
    expect(screen.getByLabelText("Dönem")).toHaveValue("");
    expect(screen.getByLabelText("Dönem")).toHaveAccessibleDescription(PERIOD_TEXT.error);
  });
});
