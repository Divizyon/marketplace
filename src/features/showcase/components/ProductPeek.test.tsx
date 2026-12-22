import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductPeek, type PeekProduct } from "./ProductPeek";

const PRODUCT: PeekProduct = {
  slug: "kara-masal",
  name: "Kara Masal",
  summary: "İki kişilik dövüş oyunu.",
  category: "Oyun",
  maturity: "beta",
  cover: null,
  icon: null,
  views: 7,
};

function setup() {
  render(
    <>
      <ProductPeek product={PRODUCT}>
        <button type="button">kart</button>
      </ProductPeek>
      <div data-testid="baska-kaydirici" />
    </>,
  );
  return screen.getByText("kart");
}
const peek = () => document.querySelector("[data-product-peek]");
const enter = (node: Element, pointerType = "mouse") =>
  fireEvent.pointerEnter(node, { pointerType });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("ProductPeek (T-183)", () => {
  it("fare 1,5 sn durunca açılır, daha önce açılmaz; bilgileri ve ürün bağlantısını taşır", () => {
    const card = setup();
    enter(card);
    wait(1400);
    expect(peek()).toBeNull();
    wait(100);
    expect(peek()).toHaveTextContent("Kara Masal");
    expect(peek()).toHaveTextContent("Oyun");
    expect(peek()).toHaveTextContent("Beta");
    expect(peek()).toHaveTextContent("İki kişilik dövüş oyunu.");
    expect(peek()).toHaveTextContent("Son 30 günde 7 kez görüntülendi");
    expect(peek()?.querySelector("a")).toHaveAttribute("href", "/showcase/kara-masal");
  });

  it("erken ayrılınca, kaydırınca ya da basınca açılmaz", () => {
    const card = setup();
    for (const interrupt of [
      () => fireEvent.pointerLeave(card),
      () => fireEvent.scroll(document),
      () => fireEvent.pointerDown(card),
    ]) {
      enter(card);
      wait(1000);
      interrupt();
      wait(3000);
      expect(peek()).toBeNull();
      fireEvent.pointerLeave(card);
    }
  });

  it("kartı taşımayan bir kabın kayması (vitrin karuseli) sayacı bozmaz", () => {
    enter(setup());
    wait(1000);
    fireEvent.scroll(screen.getByTestId("baska-kaydirici"));
    wait(500);
    expect(peek()).not.toBeNull();
  });

  it("Esc, kaydırma ve farenin çıkması kapatır", () => {
    const card = setup();
    for (const close of [
      () => fireEvent.keyDown(window, { key: "Escape" }),
      () => fireEvent.scroll(document),
      () => fireEvent.pointerLeave(peek()!),
    ]) {
      enter(card);
      wait(1500);
      expect(peek()).not.toBeNull();
      close();
      expect(peek()).toBeNull();
      fireEvent.pointerLeave(card);
    }
  });

  it("açık karta basınca kapanmaz (tıklama ürün sayfasını açar)", () => {
    enter(setup());
    wait(1500);
    fireEvent.pointerDown(peek()!.querySelector("a")!);
    expect(peek()).not.toBeNull();
  });

  it("dokunmatikte açılmaz", () => {
    enter(setup(), "touch");
    wait(3000);
    expect(peek()).toBeNull();
  });
});
