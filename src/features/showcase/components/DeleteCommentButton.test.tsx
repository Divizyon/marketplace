import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const { refresh, deleteOwnProductComment } = vi.hoisted(() => ({
  refresh: vi.fn(),
  deleteOwnProductComment: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../comment-actions", () => ({ deleteOwnProductComment }));

const { DeleteCommentButton } = await import("./DeleteCommentButton");

const COMMENT_ID = "00000000-0000-4000-8000-0000000000c1";

beforeAll(() => {
  // jsdom <dialog> yöntemlerini uygulamıyor.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

afterEach(() => vi.clearAllMocks());

describe("DeleteCommentButton (T-154)", () => {
  it("Sil onay penceresi açar; Vazgeç hiçbir şey çağırmaz", async () => {
    const user = userEvent.setup();
    render(<DeleteCommentButton commentId={COMMENT_ID} />);

    await user.click(screen.getByRole("button", { name: "Sil" }));
    expect(screen.getByRole("dialog", { name: "Yorumu sil" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(deleteOwnProductComment).not.toHaveBeenCalled();
  });

  it("onaylanınca yorumu siler ve sayfayı yeniler", async () => {
    deleteOwnProductComment.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<DeleteCommentButton commentId={COMMENT_ID} />);

    await user.click(screen.getByRole("button", { name: "Sil" }));
    await user.click(screen.getByRole("button", { name: "Yorumu sil" }));

    expect(deleteOwnProductComment).toHaveBeenCalledWith(COMMENT_ID);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("silinemezse pencerede hata gösterir", async () => {
    deleteOwnProductComment.mockResolvedValue({
      ok: false,
      error: "Yorum bulunamadı ya da zaten silinmiş.",
    });
    const user = userEvent.setup();
    render(<DeleteCommentButton commentId={COMMENT_ID} />);

    await user.click(screen.getByRole("button", { name: "Sil" }));
    await user.click(screen.getByRole("button", { name: "Yorumu sil" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Yorum bulunamadı ya da zaten silinmiş.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
