import { act, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ReviewNav } from "./ReviewNav";
import { ReviewSidebarNav } from "./ReviewSidebarNav";

const nav = vi.hoisted(() => ({ pathname: "/review" }));
const read_waiting_counts = vi.hoisted(() => vi.fn());
vi.mock("../count_actions", () => ({ read_waiting_counts }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

it("dokuz bölüm dört grupta", () => {
  render(<ReviewSidebarNav />);
  expect(screen.getAllByRole("link")).toHaveLength(9);
  for (const group of ["İnceleme", "Ürünler", "Vitrin", "Program"]) screen.getByText(group);
});

it.each([
  ["/review", "İnceleme kuyruğu"],
  ["/review/0f0e", "İnceleme kuyruğu"],
  ["/review/past-products/new", "Geçmiş ürünler"],
])("%s adresinde yalnız '%s' seçilidir", (pathname, label) => {
  nav.pathname = pathname;
  render(<ReviewSidebarNav />);
  const current = screen.getAllByRole("link").filter((l) => l.hasAttribute("aria-current"));
  expect(current.map((l) => l.textContent)).toEqual([label]);
});

it("inceleme layout'unun okuduğu sayıları gösterir, sıfırı ve hatayı gizler", async () => {
  await act(async () => {
    render(
      <>
        <div data-testid="kenar">
          <ReviewSidebarNav />
        </div>
        <ReviewNav
          counts={{
            queue: Promise.resolve(4),
            teams: Promise.resolve(0),
            periods: Promise.resolve(null),
          }}
        />
      </>,
    );
  });
  const sidebar = within(screen.getByTestId("kenar"));
  sidebar.getByRole("link", { name: /^İnceleme kuyruğu\s*\(4 başvuru bekliyor\)$/ });
  sidebar.getByRole("link", { name: "Ekipler" });
  sidebar.getByRole("link", { name: "Dönemler" });
});

it("bölüm değişince yalnız bekleyen sayılar yenilenir; okunamayan sayı eskisini silmez", async () => {
  nav.pathname = "/review";
  const counts = {
    queue: Promise.resolve(1),
    comments: Promise.resolve(2),
    teams: Promise.resolve(136),
  };
  const view = () => (
    <>
      <div data-testid="kenar">
        <ReviewSidebarNav />
      </div>
      <ReviewNav counts={counts} />
    </>
  );
  const { rerender } = render(view());
  await act(async () => {});
  expect(read_waiting_counts).not.toHaveBeenCalled();

  read_waiting_counts.mockResolvedValue({ queue: 5, comments: null });
  nav.pathname = "/review/teams";
  await act(async () => rerender(view()));

  expect(read_waiting_counts).toHaveBeenCalledTimes(1);
  const sidebar = within(screen.getByTestId("kenar"));
  sidebar.getByRole("link", { name: /^İnceleme kuyruğu\s*\(5 / });
  sidebar.getByRole("link", { name: /^Yorumlar\s*\(2 / });
  sidebar.getByRole("link", { name: /^Ekipler\s*\(136 / });
});
