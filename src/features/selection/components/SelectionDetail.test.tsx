import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SelectionCandidate,
  SelectionDetailData,
  SelectionProductItem,
  SelectionShareLink,
  UpdateSelectionState,
} from "../types";
import { SELECTION_SHARE_LOAD_FAILED } from "../types";
import { SAME_TITLE_SAVED_WARNING } from "../warnings";
import { ARCHIVED_LOCK_MESSAGE, SelectionDetail } from "./SelectionDetail";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/review/selections/00000000-0000-4000-8000-0000000000aa",
  useSearchParams: () => new URLSearchParams(),
}));
const { updateSelection, removeSelectionProduct } = vi.hoisted(() => ({
  updateSelection: vi.fn(),
  removeSelectionProduct: vi.fn(),
}));
vi.mock("../actions", () => ({
  updateSelection,
  removeSelectionProduct,
  addSelectionProduct: vi.fn(),
  reorderSelectionProducts: vi.fn(),
  setSelectionProductNote: vi.fn(),
  publishSelection: vi.fn(),
  closeSelection: vi.fn(),
  archiveSelection: vi.fn(),
  unarchiveSelection: vi.fn(),
  getSelectionQrPng: vi.fn(),
  copySelection: vi.fn(async () => ({})),
}));

const AFTER_REMOVE = "2026-12-12T09:01:00.000001+00:00";

// jsdom <dialog>.showModal/close desteklemez; yalnızca `open` özniteliğini taklit eder.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  replace.mockReset();
  updateSelection.mockReset();
  updateSelection.mockResolvedValue({} satisfies UpdateSelectionState);
  removeSelectionProduct.mockReset();
  removeSelectionProduct.mockResolvedValue({ ok: true, updated_at: AFTER_REMOVE });
});

// Sentetik veri.
function candidate(id: string, name: string): SelectionCandidate {
  return { id, name, team_name: "Squad 03", maturity: "beta", cover_url: null };
}

const A = candidate("a", "Ankara Atlası");
const B = candidate("b", "Bursa Bülteni");
const C = candidate("c", "Çorum Çizelgesi");

const ITEMS: SelectionProductItem[] = [
  { product: B, position: 1, note: "Açılışta göster" },
  { product: A, position: 2, note: null, unpublished: true },
  { product: C, position: 3, note: null },
];

const SELECTION: SelectionDetailData = {
  id: "00000000-0000-4000-8000-0000000000aa",
  title: "Demo Günü seçkisi",
  description: "Sentetik açıklama.",
  event_date: "2027-01-15",
  status: "published",
  updated_at: "2026-12-12T09:00:00.123456+00:00",
  updated_by_name: "Test Kullanıcı",
};

const SHARE: SelectionShareLink = {
  code: "AB2CD3EF",
  url: "https://marketplace.divizyon.dev/s/AB2CD3EF",
  display: "marketplace.divizyon.dev/s/AB2CD3EF",
  qr_svg: "<svg></svg>",
};

function setup(
  selection: Partial<SelectionDetailData> = {},
  items = ITEMS,
  share: SelectionShareLink | null = SHARE,
  skippedCount = 0,
  sameTitle = false,
) {
  render(
    <SelectionDetail
      selection={{ ...SELECTION, ...selection }}
      items={items}
      candidates={[]}
      share={share}
      copyId="00000000-0000-4000-8000-0000000000cc"
      skippedCount={skippedCount}
      sameTitle={sameTitle}
    />,
  );
  return { user: userEvent.setup() };
}

describe("SelectionDetail · oluşturma sonrası aynı başlık uyarısı (T-064 · AC-4.1.1-03 · TS-F4.1-005)", () => {
  it("adres `same_title=1` taşıyorsa uyarı gösterilir; seçki düzenlenebilir kalır", () => {
    setup({ status: "draft" }, ITEMS, null, 0, true);

    expect(screen.getByText(SAME_TITLE_SAVED_WARNING).closest("[role='status']")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(SELECTION.title);
  });

  it("işaret yoksa uyarı gösterilmez", () => {
    setup({ status: "draft" }, ITEMS, null);
    expect(screen.queryByText(SAME_TITLE_SAVED_WARNING)).not.toBeInTheDocument();
  });
});

const selectedList = () => screen.getByRole("list", { name: "Seçkideki ürünler" });

function order() {
  return within(selectedList())
    .getAllByRole("listitem")
    .filter((li) => li.parentElement === selectedList())
    .map((li) => li.querySelector("[class*='name']")?.textContent);
}

describe("SelectionDetail · yayımlama ve paylaşım (T-068)", () => {
  it("Yayında seçkide Kapat ve paylaşım paneli görünür (AC-4.1.5-02, -04)", () => {
    setup({ status: "published" });

    expect(screen.getByRole("button", { name: "Kapat" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Yayınla" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Paylaş" })).toBeInTheDocument();
    expect(screen.getByTestId("selection-share-link")).toHaveTextContent(SHARE.display);
  });

  it.each(["draft", "closed"] as const)(
    "%s seçkide Yayınla görünür, paylaşım paneli gizlidir (AC-4.1.5-03)",
    (status) => {
      setup({ status }, ITEMS, null);

      expect(screen.getByRole("button", { name: "Yayınla" })).toBeEnabled();
      expect(screen.queryByRole("heading", { name: "Paylaş" })).not.toBeInTheDocument();
      expect(screen.queryByText(SELECTION_SHARE_LOAD_FAILED)).not.toBeInTheDocument();
    },
  );

  it("ürünsüz Taslak seçkide Yayınla pasiftir (AC-4.1.5-01)", () => {
    setup({ status: "draft" }, [], null);
    expect(screen.getByRole("button", { name: "Yayınla" })).toBeDisabled();
  });

  it("Yayında seçkinin bağlantısı okunamazsa panel yerine hata görünür", () => {
    setup({ status: "published" }, ITEMS, null);
    expect(screen.getByText(SELECTION_SHARE_LOAD_FAILED)).toBeInTheDocument();
  });
});

describe("SelectionDetail · kopyalama (T-070)", () => {
  it.each(["draft", "published", "closed", "archived"] as const)(
    "%s seçkide 'Seçkiyi kopyala' görünür; paylaşımdaki 'Kopyala' ile karışmaz (AC-4.1.7-01 · TS-F4.1-036)",
    (status) => {
      setup({ status }, ITEMS, status === "published" ? SHARE : null);
      expect(screen.getByRole("button", { name: "Seçkiyi kopyala" })).toBeEnabled();
    },
  );

  it("pencere varsayılan '(Kopya)' başlığı ve kaynakta yayında olmayan ürün sayısıyla açılır (AC-4.1.7-01, -02)", async () => {
    const { user } = setup({ status: "archived" }, ITEMS, null);
    await user.click(screen.getByRole("button", { name: "Seçkiyi kopyala" }));

    const dialog = screen.getByRole("dialog", { name: "Seçkiyi kopyala" });
    expect(within(dialog).getByLabelText(/Başlık/)).toHaveValue("Demo Günü seçkisi (Kopya)");
    expect(dialog).toHaveTextContent("1 ürün yayında olmadığı için kopyalanmayacak.");
  });

  it("kopyaya yönlendirildikten sonra alınmayan ürün sayısı bildirilir (AC-4.1.7-02 · TS-F4.1-037)", () => {
    setup({ status: "draft" }, ITEMS, null, 2);
    expect(screen.getByText("2 ürün yayında olmadığı için kopyalanmadı.")).toBeInTheDocument();
  });

  it("kopya Taslak açıldığında paylaşım paneli yoktur; bağlantı yayımlanınca üretilir (AC-4.1.7-03 · TS-F4.1-038)", () => {
    setup({ status: "draft" }, ITEMS, null, 1);
    expect(screen.queryByRole("heading", { name: "Paylaş" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("selection-share-link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yayınla" })).toBeInTheDocument();
  });
});

describe("SelectionDetail · arşiv (T-069)", () => {
  it("arşivdeki seçkide paylaşım paneli, Yayınla ve Kapat yoktur; Geri Getir vardır (AC-4.1.6-02 · TS-F4.1-034)", () => {
    setup({ status: "archived" }, ITEMS, SHARE);

    expect(screen.getByRole("button", { name: "Geri Getir" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Yayınla" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kapat" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Arşive Kaldır" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Paylaş" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("selection-share-link")).not.toBeInTheDocument();
  });

  it("Yayında seçkide arşiv butonu yerine önce kapatılması gerektiği yazar (AC-4.1.6-01)", () => {
    setup({ status: "published" });
    expect(screen.queryByRole("button", { name: "Arşive Kaldır" })).not.toBeInTheDocument();
    expect(screen.getByText("Arşivlemek için önce seçkiyi kapatın.")).toBeInTheDocument();
  });
});

describe("SelectionDetail", () => {
  it("başlık, tarih, açıklama, durum, ürün sayısı, son düzenleyen ve ürünler sunum sırasıyla görünür (AC-4.1.3-01 · TS-F4.1-015)", () => {
    setup();

    expect(screen.getByRole("heading", { level: 1, name: SELECTION.title })).toBeInTheDocument();
    expect(screen.getByTestId("selection-status")).toHaveTextContent("Durum: Yayında");
    const text = document.querySelector('dl[aria-label="Seçki özeti"]')?.textContent ?? "";
    expect(text).toContain("Etkinlik tarihi");
    expect(text).toContain("2027");
    expect(text).toContain(SELECTION.description);
    expect(text).toContain("Ürün sayısı3");
    expect(text).toContain("Son düzenleyenTest Kullanıcı · ");
    expect(order()).toEqual(["1. Bursa Bülteni", "2. Ankara Atlası", "3. Çorum Çizelgesi"]);
  });

  it("açıklama yoksa ve son düzenleyen okunamazsa yerine metin gösterilir (AC-4.1.3-01)", () => {
    setup({ description: null, updated_by_name: null });
    expect(screen.getByText("Açıklama yok")).toBeInTheDocument();
    expect(screen.getByText(/^Bilinmiyor · /)).toBeInTheDocument();
  });

  it("ürün onayla çıkarılır; 'Vazgeç' ürünü listede bırakır (AC-4.1.3-02 · TS-F4.1-018)", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Bursa Bülteni ürününü seçkiden çıkar" }));
    const dialog = screen.getByRole("dialog", { name: "Ürünü seçkiden çıkar" });
    expect(dialog).toHaveTextContent("“Bursa Bülteni” seçkiden çıkarılacak");
    await user.click(within(dialog).getByRole("button", { name: "Vazgeç" }));
    expect(order()).toHaveLength(3);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Bursa Bülteni ürününü seçkiden çıkar" }));
    await user.click(
      within(screen.getByRole("dialog", { name: "Ürünü seçkiden çıkar" })).getByRole("button", {
        name: "Çıkar",
      }),
    );
    expect(order()).toEqual(["1. Ankara Atlası", "2. Çorum Çizelgesi"]);
    expect(screen.getByRole("heading", { name: "Seçkideki ürünler (2)" })).toBeInTheDocument();
    expect(removeSelectionProduct).toHaveBeenCalledWith(SELECTION.id, SELECTION.updated_at, "b");
  });

  it("ürün işleminin döndürdüğü sürüm bilgi formuna geçer; kendi değişikliği 'başka biri değiştirdi' sayılmaz (AC-4.1.3-05)", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Bursa Bülteni ürününü seçkiden çıkar" }));
    await user.click(
      within(screen.getByRole("dialog", { name: "Ürünü seçkiden çıkar" })).getByRole("button", {
        name: "Çıkar",
      }),
    );

    await waitFor(() =>
      expect(document.querySelector('input[name="updated_at"]')).toHaveValue(AFTER_REMOVE),
    );
  });

  it("arşivdeki seçki düzenlemeye kapalıdır: form ve ürün eylemleri yoktur (AC-4.1.3-03 · TS-F4.1-019)", () => {
    setup({ status: "archived" });

    expect(screen.getByText(ARCHIVED_LOCK_MESSAGE)).toBeInTheDocument();
    expect(screen.getByTestId("selection-status")).toHaveTextContent("Durum: Arşiv");
    expect(screen.queryByRole("form", { name: "Seçki bilgileri" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Başlık/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /seçkiden çıkar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /taşı$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /not/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.queryByTestId("drag-handle-a")).not.toBeInTheDocument();
    // Ürünler sırasıyla yine görünür.
    expect(order()).toEqual(["1. Bursa Bülteni", "2. Ankara Atlası", "3. Çorum Çizelgesi"]);
  });

  it.each(["draft", "published", "closed"] as const)(
    "%s seçkide düzenleme formu açıktır (AC-4.1.3-02, AC-4.1.3-03)",
    (status) => {
      setup({ status });
      expect(screen.getByRole("form", { name: "Seçki bilgileri" })).toBeInTheDocument();
      expect(screen.queryByText(ARCHIVED_LOCK_MESSAGE)).not.toBeInTheDocument();
    },
  );

  it("yayında olmayan ürün 'Yayında değil' etiketi ve uyarıyla gösterilir (AC-4.1.3-06 · TS-F4.1-021)", () => {
    setup();

    expect(screen.getByTestId("unpublished-mark-a")).toHaveTextContent("Yayında değil");
    expect(screen.queryByTestId("unpublished-mark-b")).not.toBeInTheDocument();
    expect(screen.queryByTestId("unpublished-mark-c")).not.toBeInTheDocument();
    expect(screen.getByText("1 ürün artık yayında değil.")).toBeInTheDocument();
    expect(screen.getByText(/Ziyaretçiler bu ürünleri seçkide görmez/)).toBeInTheDocument();
  });

  it("tüm ürünler yayındaysa uyarı gösterilmez (AC-4.1.3-06)", () => {
    setup({}, [{ product: A, position: 1, note: null }]);
    expect(screen.queryByText(/artık yayında değil/)).not.toBeInTheDocument();
  });

  it("ürün araması sayfa adresine yazılır (T-065 araması · AGENTS.md · Arama)", async () => {
    const { user } = setup({ status: "draft" });
    const box = screen.getByRole("searchbox");
    await user.type(box, "İstanbul{Enter}");
    expect(replace).toHaveBeenCalledWith(
      "/review/selections/00000000-0000-4000-8000-0000000000aa?q=%C4%B0stanbul",
      { scroll: false },
    );
  });
});
