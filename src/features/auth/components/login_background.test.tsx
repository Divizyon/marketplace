import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Login_background } from "./login_background";

const products = ["Ada", "Deniz"].map((name) => ({
  name,
  id: name,
  url: "/" + name,
  category: "Sanat",
  maturity: "Demo",
}));
function setup(matches = true) {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hasAttribute("data-slot")
      ? new DOMRect(0, 200, 100, 100)
      : new DOMRect(0, 0, 600, 800);
  });
  const { container } = render(<Login_background products={products} />);
  container.querySelectorAll("img").forEach((img) => fireEvent.load(img));
  return container;
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const tick = () =>
  act(() => {
    vi.advanceTimersByTime(4000);
  });

function finish_animation(element: HTMLElement) {
  // jsdom AnimationEvent sağlamadığında React önekli olayı dinler.
  fireEvent.animationEnd(element);
  fireEvent(element, new Event("webkitAnimationEnd", { bubbles: true }));
}

it("küçülme tamamlanmadan ikinci kart açmaz ve sıradaki ürünü değiştirir", () => {
  setup();
  tick();
  const first = screen.getByText(/Ada|Deniz/);
  expect(screen.getByText("Demo")).toBeInTheDocument();
  finish_animation(first.parentElement!);
  tick();
  expect(screen.getByText(/Ada|Deniz/)).toBe(first);
  finish_animation(first.parentElement!.parentElement!);
  expect(screen.queryByText("Demo")).toBeNull();
  tick();
  expect(screen.getByText(/Ada|Deniz/).textContent).not.toBe(first.textContent);
});
it("gizli sekmede ve elle duraklatıldığında seçim yapmaz", () => {
  const container = setup();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  tick();
  expect(container.querySelector('[data-running="false"]')).toBeTruthy();
  hidden.mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  fireEvent.click(screen.getByRole("button"));
  tick();
  expect(screen.queryByText("Demo")).toBeNull();
  fireEvent.click(screen.getByRole("button"));
  tick();
  expect(screen.getByText("Demo")).toBeInTheDocument();
});
it("azaltılmış harekette ikonlar sabittir", () => {
  setup(false);
  tick();
  expect(screen.queryByText("Demo")).toBeNull();
});
