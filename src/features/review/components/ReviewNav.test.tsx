import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReviewNav } from "./ReviewNav";

vi.mock("next/navigation", () => ({ usePathname: () => "/review/comments" }));

describe("ReviewNav", () => {
  it("her sekmenin sayısını anlamıyla sunar ve seçili bağlantıyı korur", async () => {
    await act(async () => {
      render(<ReviewNav counts={{ queue: Promise.resolve(4), comments: Promise.resolve(3) }} />);
    });
    const comments = screen.getByRole("link", { name: "Yorumlar (3 yorum onay bekliyor)" });
    expect(comments).toHaveAttribute("href", "/review/comments");
    expect(comments).toHaveAttribute("aria-current", "page");
    expect(comments.querySelector("[class*=count]")).toHaveTextContent("3");
    expect(
      screen.getByRole("link", { name: "İnceleme kuyruğu (4 başvuru bekliyor)" }),
    ).toHaveAttribute("href", "/review");
  });

  it("bekleyen veya başarısız sayılar diğer sekmeleri engellemez, sıfır gösterilir", async () => {
    await act(async () => {
      render(
        <ReviewNav
          counts={{
            queue: new Promise(() => {}),
            teams: Promise.resolve(null),
            published: Promise.resolve(0),
          }}
        />,
      );
    });
    expect(screen.getAllByRole("link")).toHaveLength(9);
    screen.getByRole("link", { name: "Yayındaki ürünler (0 ürün)" });
    for (const name of ["İnceleme kuyruğu", "Ekipler", "Yorumlar"]) {
      expect(screen.getByRole("link", { name }).querySelector("[class*=count]")).toBeNull();
    }
  });
});
