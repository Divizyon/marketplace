import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReviewNav } from "./ReviewNav";

vi.mock("next/navigation", () => ({ usePathname: () => "/review/comments" }));

describe("ReviewNav · Yorumlar sekmesi (T-154)", () => {
  it("en sondadır, seçilidir ve bekleyen sayıyı sayaç rozetiyle gösterir", () => {
    render(<ReviewNav pendingComments={3} />);
    const links = screen.getAllByRole("link");
    const comments = links[links.length - 1];
    expect(comments).toHaveAttribute("href", "/review/comments");
    expect(comments).toHaveAttribute("aria-current", "page");
    expect(comments).toHaveAccessibleName("Yorumlar (3 onay bekliyor)");
    expect(comments.querySelector("[class*=count]")).toHaveTextContent("3");
  });

  it.each([0, null, undefined])("sayı %s ise rozet çizilmez", (count) => {
    render(<ReviewNav pendingComments={count} />);
    const comments = screen.getByRole("link", { name: "Yorumlar" });
    expect(comments.querySelector("[class*=count]")).toBeNull();
  });
});
