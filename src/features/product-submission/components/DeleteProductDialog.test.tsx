import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { DeleteProductDialog } from "./DeleteProductDialog";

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
function setup(props: Partial<React.ComponentProps<typeof DeleteProductDialog>> = {}) {
  const action = vi.fn(async () => ({}));
  render(
    <DeleteProductDialog
      productName="Örnek Ürün"
      status="draft"
      isOwner
      action={action}
      {...props}
    />,
  );
  return { action, user: userEvent.setup() };
}

describe("DeleteProductDialog", () => {
  it("taslak + Ürün Sahibi: Sil düğmesi görünür (AC-1.1.4-01)", () => {
    setup();
    expect(screen.getByRole("button", { name: "Sil" })).toBeInTheDocument();
  });

  it("kapalıyken pencere açık değildir ve <dialog>'a display veren sınıf verilmez (tarayıcı gizleyebilsin)", () => {
    setup();
    const dialog = document.querySelector("dialog");
    expect(dialog).not.toHaveAttribute("open");
    expect(dialog).not.toHaveClass("stack");
  });

  it("ekip üyesine (Ürün Sahibi değil) hiçbir şey çizilmez (AC-1.1.4-01)", () => {
    const { action } = setup({ isOwner: false });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it.each(["pending_review", "published", "unpublished", "archived"] as const)(
    "%s durumunda Ürün Sahibi'ne de görünmez (AC-1.1.4-01)",
    (status) => {
      setup({ status });
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    },
  );

  it("Sil'e basınca ürün adını gösteren onay penceresi açılır, işlem henüz çağrılmaz (AC-1.1.4-02)", async () => {
    const { action, user } = setup();
    await user.click(screen.getByRole("button", { name: "Sil" }));
    const dialog = screen.getByRole("dialog", { name: "Taslağı sil" });
    expect(dialog).toHaveTextContent("“Örnek Ürün” taslağını silmek istiyor musunuz?");
    expect(action).not.toHaveBeenCalled();
  });

  it("ad boşsa 'Adsız taslak' yazar", async () => {
    const { user } = setup({ productName: null });
    await user.click(screen.getByRole("button", { name: "Sil" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("“Adsız taslak”");
  });

  it("Vazgeç pencereyi kapatır ve işlemi çağırmaz: kayıt değişmez (AC-1.1.4-02)", async () => {
    const { action, user } = setup();
    await user.click(screen.getByRole("button", { name: "Sil" }));
    await user.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("onaylayınca sunucu işlemi bir kez çağrılır", async () => {
    const { action, user } = setup();
    await user.click(screen.getByRole("button", { name: "Sil" }));
    await user.click(screen.getByRole("button", { name: "Taslağı sil" }));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("sunucu hata dönerse mesaj pencerede gösterilir", async () => {
    const { user } = setup({ action: vi.fn(async () => ({ error: "Ürün şu an silinemedi." })) });
    await user.click(screen.getByRole("button", { name: "Sil" }));
    await user.click(screen.getByRole("button", { name: "Taslağı sil" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ürün şu an silinemedi.");
  });
});
