import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/shared/result";
import type { ProductImageView } from "../image-types";
import type { ProductFormOptions, SaveDraftState } from "../types";
import { ProductEditPanel } from "./ProductEditPanel";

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
});

// Sentetik veri.
const ID = "00000000-0000-4000-8000-0000000000aa";
const V1 = "2026-12-05T10:00:00+00:00";
const V2 = "2026-12-05T10:05:00+00:00";
const OPTIONS: ProductFormOptions = {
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

function setup(isOwner = true, images: Result<ProductImageView[]> = ok([])) {
  render(
    <ProductEditPanel
      productId={ID}
      status="draft"
      isOwner={isOwner}
      options={OPTIONS}
      hasLiveEligibleLink={false}
      images={images}
      deleteAction={deleteAction}
      initial={{
        updatedAt: V1,
        values: {
          name: "Örnek Ürün",
          summary: null,
          description: null,
          category: null,
          platform: null,
          source: null,
          slug: null,
          partner_id: null,
          technologies: [],
          maturity: null,
          support_email: null,
        },
      }}
    />,
  );
}

async function confirmDelete() {
  await userEvent.click(screen.getByRole("button", { name: "Sil" }));
  await userEvent.click(screen.getByRole("button", { name: "Taslağı sil" }));
}

beforeEach(() => {
  vi.clearAllMocks();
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
    setup(true, fail("Görseller şu an yüklenemiyor."));

    expect(screen.getByRole("alert")).toHaveTextContent("Görseller şu an yüklenemiyor.");
    expect(screen.queryByText("Kapak görseli ekleyin.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Taslak Kaydet" }));
    await screen.findByText("Taslak kaydedildi.");
  });

  it("Ürün Sahibi değilse Sil düğmesi yoktur, form çalışır", () => {
    setup(false);
    expect(screen.queryByRole("button", { name: "Sil" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Taslak Kaydet" })).toBeInTheDocument();
  });
});
