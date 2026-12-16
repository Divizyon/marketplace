import { fireEvent, render, screen } from "@testing-library/react";
import Link from "next/link";
import { StrictMode, type MouseEvent } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { visit, open } = vi.hoisted(() => ({ visit: vi.fn(), open: vi.fn() }));
vi.mock("../access-actions", () => ({
  record_collection_visit: visit,
  record_collection_product_open: open,
}));

import { CollectionVisitTracker } from "./CollectionVisitTracker";

const PRODUCTS = [{ id: "p1", slug: "sehir-rehberi" }];

/** jsdom gezinmeyi desteklemez. */
const stay = (event: MouseEvent) => event.preventDefault();

function page(collection_id = "c1") {
  return (
    <StrictMode>
      <CollectionVisitTracker collection_id={collection_id} channel="qr" products={PRODUCTS}>
        <Link href="/showcase/sehir-rehberi?from=c1" onClick={stay}>
          <span>Şehir Rehberi</span>
        </Link>
        <Link href="/showcase/baska">Başka ürün</Link>
        <Link href="/">Keşfet</Link>
        <button type="button">Paylaş</button>
      </CollectionVisitTracker>
    </StrictMode>
  );
}

beforeEach(() => {
  visit.mockReset().mockResolvedValue(undefined);
  open.mockReset().mockResolvedValue(undefined);
});

describe("CollectionVisitTracker (US-8.2.4)", () => {
  it("ziyareti koleksiyon başına bir kez sayar", () => {
    const { rerender } = render(page());
    rerender(page());
    expect(visit.mock.calls).toEqual([["c1", "qr"]]);
    rerender(page("c2"));
    expect(visit).toHaveBeenCalledTimes(2);
  });

  it("ürün bağlantısına basmayı, içindeki öğeden gelse de sayar", () => {
    render(page());
    fireEvent.click(screen.getByText("Şehir Rehberi"));
    expect(open.mock.calls).toEqual([["c1", "p1"]]);
  });

  it("orta tuşu sayar, sağ tuşu saymaz", () => {
    render(page());
    const link = screen.getByRole("link", { name: "Şehir Rehberi" });
    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
    expect(open).not.toHaveBeenCalled();
    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("koleksiyon dışı bağlantı ve düğme ürün açılışı değildir", () => {
    render(page());
    fireEvent.click(screen.getByText("Paylaş"));
    fireEvent(
      screen.getByText("Başka ürün"),
      new MouseEvent("auxclick", { bubbles: true, button: 1 }),
    );
    fireEvent(screen.getByText("Keşfet"), new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    expect(open).not.toHaveBeenCalled();
  });

  it("sayım isteği düşerse sayfa çalışmaya devam eder", async () => {
    visit.mockRejectedValue(new Error("ağ"));
    render(page());
    await Promise.resolve();
    expect(screen.getByText("Şehir Rehberi")).toBeInTheDocument();
  });
});
