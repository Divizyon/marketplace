import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ProductStatus } from "@/shared/product-status";
import type { FormState } from "@/shared/result";
import type { UnpublishProductAction } from "../types";
import { UnpublishProductDialog } from "./unpublish_product_dialog";

// jsdom'da modalın açık/kapalı durumunu open özniteliğiyle taklit et.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

const REASON = "12345678901234567890";

function setup(status: ProductStatus = "published", action = vi.fn<UnpublishProductAction>()) {
  render(<UnpublishProductDialog product_name="Örnek Ürün" status={status} action={action} />);
  return { action, user: userEvent.setup() };
}

function open_button() {
  return screen.getByRole("button", { name: "Yayından Kaldır" });
}

function dialog_controls() {
  const dialog = screen.getByRole("dialog", { name: "Ürünü yayından kaldır" });
  return {
    dialog,
    reason: within(dialog).getByRole("textbox", { name: "Gerekçe" }),
    confirm: within(dialog).getByRole("button", { name: "Yayından Kaldır" }),
  };
}

describe("UnpublishProductDialog", () => {
  it("Yayında durumunda düğmeyi gösterir", () => {
    setup();
    expect(open_button()).toBeInTheDocument();
  });

  it.each(["draft", "pending_review", "unpublished", "archived"] as const)(
    "%s durumunda düğmeyi göstermez",
    (status) => {
      setup(status);
      expect(screen.queryByRole("button", { name: "Yayından Kaldır" })).not.toBeInTheDocument();
    },
  );

  it("ürün adını ve yazılan gerekçeyi gösterir, kısa gerekçede onayı pasif tutar", async () => {
    const { action, user } = setup();
    await user.click(open_button());
    const { dialog, reason, confirm } = dialog_controls();

    expect(dialog).toHaveTextContent("Örnek Ürün");
    expect(confirm).toBeDisabled();
    await user.type(reason, " 1234567890123456789 ");
    expect(reason).toHaveValue(" 1234567890123456789 ");
    expect(dialog).toHaveTextContent("19 karakter · En az 20 karakter");
    await user.click(confirm);
    expect(confirm).toBeDisabled();
    expect(action).not.toHaveBeenCalled();
  });

  it("geçerli gerekçeyle bile vazgeçince action çağrılmaz", async () => {
    const { action, user } = setup();
    await user.click(open_button());
    const { dialog, reason, confirm } = dialog_controls();

    await user.type(reason, REASON);
    expect(confirm).toBeEnabled();
    await user.click(within(dialog).getByRole("button", { name: "Vazgeç" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("onayda gerekçeyi gönderir ve yanıt beklerken tekrar gönderimi engeller", async () => {
    const { promise, resolve } = Promise.withResolvers<FormState>();
    const { action, user } = setup(
      "published",
      vi.fn(() => promise),
    );
    await user.click(open_button());
    const { reason, confirm } = dialog_controls();
    await user.type(reason, " " + REASON + " ");

    expect(action).not.toHaveBeenCalled();
    await user.click(confirm);
    expect(confirm).toBeDisabled();
    await user.click(confirm);
    expect(action).toHaveBeenCalledExactlyOnceWith({}, REASON);

    await act(async () => resolve({ success: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Yayından Kaldır" })).not.toBeInTheDocument();
  });

  it("sunucudaki gerekçe hatasını gerekçe alanına bağlar", async () => {
    const { user } = setup(
      "published",
      vi.fn(async () => ({ fieldErrors: { reason: "Gerekçe en az 20 karakter olmalı." } })),
    );
    await user.click(open_button());
    const { reason, confirm } = dialog_controls();
    await user.type(reason, REASON);
    await user.click(confirm);

    expect(await screen.findByRole("alert")).toHaveTextContent("Gerekçe en az 20 karakter olmalı.");
    expect(reason).toBeInvalid();
    expect(reason).toHaveAccessibleDescription(/Gerekçe en az 20 karakter olmalı/);
  });
});

describe("UnpublishProductDialog · kendi ekibi (PO 10 Ara)", () => {
  it("disabled_reason_id ile düğme aria-disabled, açıklamaya bağlı; pencere açılmaz, action çağrılmaz", async () => {
    const action = vi.fn<UnpublishProductAction>();
    render(
      <>
        <UnpublishProductDialog
          product_name="Örnek Ürün"
          status="published"
          action={action}
          disabled_reason_id="own-team-note"
        />
        <p id="own-team-note">Kendi ekibinizin ürünü için karar veremezsiniz</p>
      </>,
    );
    const user = userEvent.setup();
    expect(open_button()).toHaveAttribute("aria-disabled", "true");
    expect(open_button()).toHaveAttribute(
      "title",
      "Kendi ekibinizin ürünü için karar veremezsiniz",
    );
    expect(open_button()).toHaveAccessibleDescription(
      "Kendi ekibinizin ürünü için karar veremezsiniz",
    );
    await user.click(open_button());
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });
});

describe('UnpublishProductDialog · mode="archive" (T-087 · TS-F6.1-010)', () => {
  it("arşiv modunda Arşivle düğmesi, en az 20 karakter gerekçe, bekleyen revizyon notu ve onayla gönderim çalışır", async () => {
    const action = vi.fn<UnpublishProductAction>(async () => ({ success: true }));
    render(
      <UnpublishProductDialog
        mode="archive"
        product_name="Geçmiş Ürün"
        status="published"
        has_pending_revision={true}
        action={action}
      />,
    );
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Arşivle" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Ürünü arşivle" });
    expect(dialog).toHaveTextContent("Geçmiş Ürün");
    expect(dialog).toHaveTextContent("Arşiv");
    expect(dialog).toHaveTextContent(/bekleyen güncellemesi/);

    const reason = within(dialog).getByRole("textbox", { name: "Gerekçe" });
    const confirm = within(dialog).getByRole("button", { name: "Arşivle" });
    expect(confirm).toBeDisabled();

    await user.type(reason, "1234567890123456789");
    expect(confirm).toBeDisabled();

    await user.type(reason, "0");
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(action).toHaveBeenCalledExactlyOnceWith({}, REASON);
  });

  it("arşiv modunda kendi ekibi düğmesini aria-disabled yapar ve pencereyi açmaz", async () => {
    const action = vi.fn<UnpublishProductAction>();
    render(
      <>
        <UnpublishProductDialog
          mode="archive"
          product_name="Geçmiş Ürün"
          status="published"
          action={action}
          disabled_reason_id="own-team-archive-note"
        />
        <p id="own-team-archive-note">Kendi ekibinizin ürünü için karar veremezsiniz</p>
      </>,
    );
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: "Arşivle" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    await user.click(button);
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });
});
