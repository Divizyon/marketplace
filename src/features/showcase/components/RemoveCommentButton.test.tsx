import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const { refresh, removeApprovedComment } = vi.hoisted(() => ({
  refresh: vi.fn(),
  removeApprovedComment: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../comment-actions", () => ({ removeApprovedComment }));

const { RemoveCommentButton } = await import("./RemoveCommentButton");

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

describe("RemoveCommentButton (T-154, PO geri bildirimi)", () => {
  it("Kaldır onay penceresi açar; Vazgeç hiçbir şey çağırmaz", async () => {
    const user = userEvent.setup();
    render(<RemoveCommentButton commentId={COMMENT_ID} />);

    await user.click(screen.getByRole("button", { name: "Kaldır" }));
    const dialog = screen.getByRole("dialog", { name: "Yorumu kaldır" });
    expect(dialog).toBeVisible();
    expect(screen.getByLabelText("Gerekçe (isteğe bağlı)")).toHaveAttribute("maxlength", "500");

    await user.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(removeApprovedComment).not.toHaveBeenCalled();
    expect(dialog).not.toHaveAttribute("open");
  });

  it("gerekçesiz onaylanınca kaldırır, pencere kapanır ve sayfa yenilenir", async () => {
    removeApprovedComment.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<RemoveCommentButton commentId={COMMENT_ID} />);

    await user.click(screen.getByRole("button", { name: "Kaldır" }));
    await user.click(screen.getByRole("button", { name: "Yorumu kaldır" }));

    expect(removeApprovedComment).toHaveBeenCalledWith(COMMENT_ID, "");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByRole("dialog", { hidden: true })).not.toHaveAttribute("open");
  });

  it("gerekçe ile gönderir", async () => {
    removeApprovedComment.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<RemoveCommentButton commentId={COMMENT_ID} />);

    await user.click(screen.getByRole("button", { name: "Kaldır" }));
    await user.type(screen.getByLabelText("Gerekçe (isteğe bağlı)"), "Kurallara aykırı");
    await user.click(screen.getByRole("button", { name: "Yorumu kaldır" }));

    expect(removeApprovedComment).toHaveBeenCalledWith(COMMENT_ID, "Kurallara aykırı");
  });

  it("hata pencerede gösterilir, pencere açık kalır", async () => {
    removeApprovedComment.mockResolvedValue({
      ok: false,
      error: "Bu yorum artık yayında değil; sayfa yenilendi.",
    });
    const user = userEvent.setup();
    render(<RemoveCommentButton commentId={COMMENT_ID} />);

    await user.click(screen.getByRole("button", { name: "Kaldır" }));
    await user.click(screen.getByRole("button", { name: "Yorumu kaldır" }));

    expect(
      await screen.findByText("Bu yorum artık yayında değil; sayfa yenilendi."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Yorumu kaldır" })).toHaveAttribute("open");
  });
});
