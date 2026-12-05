import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/shared/result";
import { WithdrawRevisionDialog } from "./WithdrawRevisionDialog";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const REVISION_ID = "00000000-0000-4000-8000-000000000002";
const action = vi.fn<(prev: FormState, fd: FormData) => Promise<FormState>>();

beforeAll(() => {
  // jsdom <dialog> yöntemlerini uygulamaz; açık/kapalı yalnızca `open` niteliğiyle izlenir.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  action.mockReset();
  action.mockResolvedValue({ success: true });
});

const renderDialog = () =>
  render(
    <WithdrawRevisionDialog productId={PRODUCT_ID} revisionId={REVISION_ID} action={action} />,
  );

describe("WithdrawRevisionDialog", () => {
  it("onay penceresi değişikliklerin saklanmayacağını söyler", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Geri çek" }));
    expect(screen.getByRole("dialog", { name: "Güncellemeyi geri çek" })).toBeInTheDocument();
    expect(screen.getByText(/değişiklikler saklanmaz/)).toBeInTheDocument();
  });

  it("vazgeç hiçbir şeyi çağırmaz", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Geri çek" }));
    await userEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(action).not.toHaveBeenCalled();
  });

  it("onayda ürün ve revizyon id'siyle withdrawRevision'ı çağırır", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Geri çek" }));
    await userEvent.click(screen.getByRole("button", { name: "Güncellemeyi geri çek" }));
    const fd = action.mock.calls[0][1];
    expect(fd.get("product_id")).toBe(PRODUCT_ID);
    expect(fd.get("revision_id")).toBe(REVISION_ID);
  });

  it("çakışma mesajını gösterir (AC-1.1.5-06)", async () => {
    action.mockResolvedValue({ error: "Bu güncelleme için az önce karar verildi." });
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Geri çek" }));
    await userEvent.click(screen.getByRole("button", { name: "Güncellemeyi geri çek" }));
    expect(
      await screen.findByText("Bu güncelleme için az önce karar verildi."),
    ).toBeInTheDocument();
  });
});
