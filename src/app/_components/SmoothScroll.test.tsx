import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SmoothScroll } from "./SmoothScroll";

function wheel(target: Element, wheelDeltaY: number, init: WheelEventInit = {}) {
  const event = new WheelEvent("wheel", {
    deltaY: -wheelDeltaY,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  Object.defineProperty(event, "wheelDeltaY", { value: wheelDeltaY });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(((options: ScrollToOptions) => {
    window.scrollY = options.top ?? 0;
  }) as typeof window.scrollTo);
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(2000);
  window.scrollY = 0;
  render(<SmoothScroll />);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.style.overflow = "";
});

it("fare tekerleğinde sayfayı adım adım hedefe kaydırır", async () => {
  expect(wheel(document.body, -120)).toBe(true);
  expect(window.scrollY).toBe(0);
  await vi.waitFor(() => expect(window.scrollY).toBe(120), { timeout: 3000 });
  expect(vi.mocked(window.scrollTo).mock.calls.length).toBeGreaterThan(2);
});

it("dokunmatik yüzeyi ve yakınlaştırmayı tarayıcıya bırakır", () => {
  expect(wheel(document.body, -17)).toBe(false);
  expect(wheel(document.body, -120, { ctrlKey: true })).toBe(false);
});

it("açık pencereye, kilitli sayfaya ve içte kayan alana karışmaz", () => {
  const { container } = render(
    <>
      <dialog open />
      <div data-testid="scroller" style={{ overflowY: "auto" }} />
    </>,
  );
  expect(wheel(container.querySelector("dialog")!, -120)).toBe(false);
  const scroller = container.querySelector("[data-testid=scroller]")!;
  vi.spyOn(scroller, "scrollHeight", "get").mockReturnValue(500);
  expect(wheel(scroller, -120)).toBe(false);
  document.body.style.overflow = "hidden";
  expect(wheel(document.body, -120)).toBe(false);
});

it("yüklenen içeriğin küçük kaymasını hedefe katar", async () => {
  wheel(document.body, -120);
  await vi.waitFor(() => expect(window.scrollY).toBeGreaterThan(0));
  window.scrollY += 10;
  await vi.waitFor(() => expect(window.scrollY).toBeCloseTo(130, 0), { timeout: 3000 });
});

it("sayfa başka yolla kayınca animasyonu bırakır", async () => {
  wheel(document.body, -1200);
  await vi.waitFor(() => expect(window.scrollY).toBeGreaterThan(100));
  window.scrollY = 0;
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(window.scrollY).toBe(0);
});
