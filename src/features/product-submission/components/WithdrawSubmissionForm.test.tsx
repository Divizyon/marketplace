import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { SubmitProductState } from "../submission-checklist";
import { WithdrawSubmissionForm } from "./WithdrawSubmissionForm";

const ID = "00000000-0000-4000-8000-000000000001";
const V1 = "2026-12-07T10:00:00.123456+00:00";

// jsdom <dialog> modal API'sini tam desteklemez.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

function setup(result: SubmitProductState = {}) {
  const action = vi.fn<(prev: SubmitProductState, fd: FormData) => Promise<SubmitProductState>>(
    async () => result,
  );
  render(<WithdrawSubmissionForm productId={ID} updatedAt={V1} action={action} />);
  return action;
}

describe("WithdrawSubmissionForm (AC-1.5.2-05)", () => {
  it("Vazgeç hiçbir şeyi çağırmaz", async () => {
    const action = setup();
    await userEvent.click(screen.getByRole("button", { name: "Başvuruyu Geri Çek" }));
    await userEvent.click(screen.getByRole("button", { name: "Vazgeç", hidden: true }));
    expect(action).not.toHaveBeenCalled();
  });

  it("onaylanınca ürün kimliği ve tam sürüm metni gönderilir; hata pencerede görünür", async () => {
    const action = setup({ error: "Başvuru şu an geri çekilemedi." });
    await userEvent.click(screen.getByRole("button", { name: "Başvuruyu Geri Çek" }));
    await userEvent.click(screen.getByRole("button", { name: "Başvuruyu geri çek", hidden: true }));
    expect(action).toHaveBeenCalledTimes(1);
    const fd = action.mock.calls[0][1];
    expect(fd.get("product_id")).toBe(ID);
    expect(fd.get("updated_at")).toBe(V1);
    expect(
      await screen.findByText("Başvuru şu an geri çekilemedi.", undefined, { timeout: 2000 }),
    ).toBeInTheDocument();
  });
});
