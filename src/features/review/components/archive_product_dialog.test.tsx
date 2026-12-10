import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ProductStatus } from "@/shared/product-status";
import type { FormState } from "@/shared/result";
import type { ArchiveProductAction } from "../types";
import { ArchiveProductDialog } from "./archive_product_dialog";

// jsdom'da modalın açık/kapalı durumunu open özniteliğiyle taklit et.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

const WARNING = "Bu ürünün bekleyen güncellemesi incelemeden çekilip Taslak olarak korunacak.";

const MODES = [
  { mode: "archive", status: "published", button: "Arşivle", title: "Ürünü arşivle" },
  { mode: "unarchive", status: "archived", button: "Yayına Al", title: "Ürünü yayına al" },
] as const;

function setup(
  mode: "archive" | "unarchive",
  status: ProductStatus,
  {
    action = vi.fn<ArchiveProductAction>(),
    has_pending_revision = false,
  }: { action?: ArchiveProductAction; has_pending_revision?: boolean } = {},
) {
  render(
    <ArchiveProductDialog
      mode={mode}
      product_name="Örnek Ürün"
      status={status}
      has_pending_revision={has_pending_revision}
      action={action}
    />,
  );
  return { action, user: userEvent.setup() };
}

describe.each(MODES)("ArchiveProductDialog · $button", ({ mode, status, button, title }) => {
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("button", { name: button }));
    const dialog = screen.getByRole("dialog", { name: title });
    return { dialog, confirm: within(dialog).getByRole("button", { name: button }) };
  };

  it("yalnızca doğru durumda düğmeyi gösterir", () => {
    setup(mode, status);
    expect(screen.getByRole("button", { name: button })).toBeInTheDocument();
  });

  it.each(
    (["draft", "pending_review", "published", "unpublished", "archived"] as const).filter(
      (s) => s !== status,
    ),
  )("%s durumunda düğme yoktur", (other) => {
    setup(mode, other);
    expect(screen.queryByRole("button", { name: button })).not.toBeInTheDocument();
  });

  it("onay penceresi ürün adını gösterir; Vazgeç ve Esc işlemi çağırmaz", async () => {
    const { action, user } = setup(mode, status);
    const { dialog } = await open(user);
    expect(dialog).toHaveTextContent("Örnek Ürün");

    // Esc tarayıcıda iptal edilebilir `cancel` olayı üretir; beklemede değilken engellenmez.
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(true);
    await user.click(within(dialog).getByRole("button", { name: "Vazgeç" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("istek sürerken düğmeler pasif, Esc engelli; ikinci tıklama yeni istek üretmez", async () => {
    const { promise, resolve } = Promise.withResolvers<FormState>();
    const action = vi.fn(() => promise);
    const { user } = setup(mode, status, { action });
    const { dialog, confirm } = await open(user);

    await user.click(confirm);
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Vazgeç" })).toBeDisabled();
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(false);
    await user.click(confirm);
    expect(action).toHaveBeenCalledOnce();

    await act(async () => resolve({ success: true }));
    expect(screen.queryByRole("button", { name: button })).not.toBeInTheDocument();
  });

  it("sunucu hatasını pencerede gösterir", async () => {
    const { user } = setup(mode, status, { action: vi.fn(async () => ({ error: "Olmadı." })) });
    const { confirm } = await open(user);
    await user.click(confirm);
    expect(await screen.findByRole("alert")).toHaveTextContent("Olmadı.");
  });
});

describe("bekleyen güncelleme uyarısı (AC-2.5.1-04)", () => {
  it("bekleyen güncellemesi olan ürünü arşivlemek engellenmez, uyarı gösterilir", async () => {
    const { user } = setup("archive", "published", { has_pending_revision: true });
    await user.click(screen.getByRole("button", { name: "Arşivle" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(WARNING);
    expect(within(dialog).getByRole("button", { name: "Arşivle" })).toBeEnabled();
  });

  it("bekleyen güncelleme yoksa uyarı çıkmaz", async () => {
    const { user } = setup("archive", "published");
    await user.click(screen.getByRole("button", { name: "Arşivle" }));
    expect(screen.getByRole("dialog")).not.toHaveTextContent(WARNING);
  });
});

describe.each(MODES)(
  "ArchiveProductDialog · $mode · kendi ekibi (PO 10 Ara)",
  ({ mode, status, button }) => {
    it("disabled_reason_id ile düğme aria-disabled, açıklamaya bağlı; pencere açılmaz, action çağrılmaz", async () => {
      const action = vi.fn<ArchiveProductAction>();
      render(
        <>
          <ArchiveProductDialog
            mode={mode}
            product_name="Örnek Ürün"
            status={status}
            action={action}
            disabled_reason_id="own-team-note"
          />
          <p id="own-team-note">Kendi ekibinizin ürünü için karar veremezsiniz</p>
        </>,
      );
      const user = userEvent.setup();
      const open = screen.getByRole("button", { name: button });
      expect(open).toHaveAttribute("aria-disabled", "true");
      expect(open).toHaveAttribute("title", "Kendi ekibinizin ürünü için karar veremezsiniz");
      expect(open).toHaveAccessibleDescription("Kendi ekibinizin ürünü için karar veremezsiniz");
      await user.click(open);
      expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
      expect(action).not.toHaveBeenCalled();
    });
  },
);
