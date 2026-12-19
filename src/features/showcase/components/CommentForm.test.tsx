import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { refresh, submitProductComment } = vi.hoisted(() => ({
  refresh: vi.fn(),
  submitProductComment: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../comment-actions", () => ({ submitProductComment }));

const { CommentForm } = await import("./CommentForm");

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";

afterEach(() => vi.clearAllMocks());

describe("CommentForm (T-154)", () => {
  it("sayaç yazdıkça güncellenir; gönderince alan boşalır ve sayfa yenilenir", async () => {
    submitProductComment.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<CommentForm productId={PRODUCT_ID} />);

    const field = screen.getByLabelText("Yorumun");
    await user.type(field, "Güzel");
    expect(screen.getByText(/5\/1000/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Gönder" }));

    expect(submitProductComment).toHaveBeenCalledWith(PRODUCT_ID, "Güzel");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(field).toHaveValue("");
  });

  it("2 karakterden kısa yorum gönderilmez, alan hatası görünür", async () => {
    const user = userEvent.setup();
    render(<CommentForm productId={PRODUCT_ID} />);

    await user.type(screen.getByLabelText("Yorumun"), " a ");
    await user.click(screen.getByRole("button", { name: "Gönder" }));

    expect(screen.getByText("Yorum en az 2 karakter olmalı.")).toBeInTheDocument();
    expect(screen.getByLabelText("Yorumun")).toHaveAttribute("aria-invalid", "true");
    expect(submitProductComment).not.toHaveBeenCalled();
  });

  it("alan 1000 karakterle sınırlıdır", () => {
    render(<CommentForm productId={PRODUCT_ID} />);
    expect(screen.getByLabelText("Yorumun")).toHaveAttribute("maxLength", "1000");
  });

  it("sunucu hatası gösterilir, metin korunur", async () => {
    submitProductComment.mockResolvedValue({
      ok: false,
      error: "Bu ürüne şu an yorum yazılamıyor.",
    });
    const user = userEvent.setup();
    render(<CommentForm productId={PRODUCT_ID} />);

    await user.type(screen.getByLabelText("Yorumun"), "Güzel ürün");
    await user.click(screen.getByRole("button", { name: "Gönder" }));

    expect(await screen.findByText("Bu ürüne şu an yorum yazılamıyor.")).toBeInTheDocument();
    expect(screen.getByLabelText("Yorumun")).toHaveValue("Güzel ürün");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("günlük sınır hatası formun altında gösterilir", async () => {
    submitProductComment.mockResolvedValue({
      ok: false,
      error: "Bugün en fazla 10 yorum yazabilirsin.",
    });
    const user = userEvent.setup();
    render(<CommentForm productId={PRODUCT_ID} />);

    const field = screen.getByLabelText("Yorumun");
    await user.type(field, "On birinci yorum");
    await user.click(screen.getByRole("button", { name: "Gönder" }));

    const message = await screen.findByText("Bugün en fazla 10 yorum yazabilirsin.");
    expect(field.getAttribute("aria-describedby")).toContain(message.parentElement!.id);
    expect(field).toHaveValue("On birinci yorum");
  });
});
