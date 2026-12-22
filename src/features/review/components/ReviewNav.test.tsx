import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReviewNav } from "./ReviewNav";

const read_waiting_counts = vi.hoisted(() => vi.fn());
vi.mock("../count_actions", () => ({ read_waiting_counts }));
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

  it("bekleyen veya başarısız sayılar diğer sekmeleri engellemez, sıfır gizlenir", async () => {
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
    for (const name of ["Yayındaki ürünler", "İnceleme kuyruğu", "Ekipler", "Yorumlar"]) {
      expect(screen.getByRole("link", { name }).querySelector("[class*=count]")).toBeNull();
    }
  });

  it("yeni sayıyı aynı bağlantıda gösterir, sıfıra düştüğünde rozeti kaldırır", async () => {
    const { rerender } = render(<ReviewNav />);
    const link = screen.getByRole("link", { name: "Eksik bilgiler" });
    for (const count of [138, 137, 0]) {
      await act(async () => {
        rerender(<ReviewNav counts={{ missing: Promise.resolve(count) }} />);
      });
      expect(link).toHaveAccessibleName(
        count ? `Eksik bilgiler (${count} ürün)` : "Eksik bilgiler",
      );
    }
    expect(link.querySelector("[class*=count]")).toBeNull();
  });

  it("son sekmeyi görünür alana alır ve yalnız taşan kenarı işaretler", () => {
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return this.getAttribute("aria-current") === "page"
          ? new DOMRect(700, 0, 100, 48)
          : new DOMRect(0, 0, 320, 60);
      });
    try {
      render(<ReviewNav />);
      const nav = screen.getByRole("navigation");
      expect(nav.scrollLeft).toBe(480);
      Object.defineProperties(nav, { scrollWidth: { value: 800 }, clientWidth: { value: 320 } });
      fireEvent.scroll(nav);
      expect(nav).toHaveAttribute("data-left");
      expect(nav).not.toHaveAttribute("data-right");
      nav.scrollLeft = 0;
      fireEvent.scroll(nav);
      expect(nav).not.toHaveAttribute("data-left");
      expect(nav).toHaveAttribute("data-right");
    } finally {
      rect.mockRestore();
    }
  });
});
