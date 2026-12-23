import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Login_background } from "./login_background";

const products = ["Ada", "Deniz", "A", "B", "C", "D", "E"].map((name) => ({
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

it("dört sütunda ürünün tüm kopyaları aynı ölçekte kalır", () => {
  const container = setup();
  const slots = Array.from(container.querySelectorAll<HTMLElement>("[data-slot]"));
  expect(new Set(slots.map((slot) => slot.dataset.slot?.split("-")[0])).size).toBe(4);
  const scales = products.map(({ id }) => {
    const values = slots
      .filter((slot) => slot.dataset.product === id)
      .map((slot) => Number(slot.style.getPropertyValue("--icon-scale")));
    expect(new Set(values).size).toBe(1);
    return values[0];
  });
  expect(Math.min(...scales)).toBe(0.7);
  expect(Math.max(...scales)).toBe(1.35);
});

it("küçülme tamamlanmadan ikinci kart açmaz ve sıradaki ürünü değiştirir", () => {
  setup();
  tick();
  const first = screen.getByRole("strong", { hidden: true });
  expect(screen.getByText("Demo")).toBeInTheDocument();
  finish_animation(first.parentElement!);
  tick();
  expect(screen.getByRole("strong", { hidden: true })).toBe(first);
  finish_animation(first.parentElement!.parentElement!);
  expect(screen.queryByText("Demo")).toBeNull();
  tick();
  expect(screen.getByRole("strong", { hidden: true }).textContent).not.toBe(first.textContent);
});

it("duraklatıp devam ederken aynı kartı dönüş bitene kadar korur", () => {
  const container = setup();
  tick();
  const card = screen.getByText("Demo");
  const button = screen.getByRole("button");
  fireEvent.click(button);
  tick();
  expect(container.querySelector('[data-running="false"]')).toContainElement(card);
  fireEvent.click(button);
  tick();
  expect(container.querySelector('[data-running="true"]')).toContainElement(card);
  expect(screen.getByText("Demo")).toBe(card);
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

it("görsel hata verince kartı kapatır ve yeni kart açmaz", () => {
  setup();
  tick();
  const card = screen.getByRole("strong", { hidden: true }).parentElement!;
  fireEvent.error(card.querySelector("img")!);
  expect(screen.queryByText("Demo")).toBeNull();
  tick();
  tick();
  expect(screen.queryByText("Demo")).toBeNull();
});
