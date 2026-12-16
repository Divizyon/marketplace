import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { parse_stats_range, type CollectionStats } from "../stats";
import { CollectionStatsView } from "./CollectionStatsView";

const EMPTY: CollectionStats = { page: 0, qr: 0, embed: 0, products: [] };

function view(stats: CollectionStats, range = "7") {
  return render(
    <CollectionStatsView
      stats={stats}
      range={parse_stats_range(range)}
      path="/review/collections/c1"
      csv_href="/indir.csv"
    />,
  );
}

describe("CollectionStatsView (US-8.2.4)", () => {
  it("ziyaretleri ve ürün açılışlarını Türkçe sayı biçimiyle gösterir", () => {
    view({
      page: 1234,
      qr: 5,
      embed: 6,
      products: [{ product_id: "1", name: "Rehber", opens: 7 }],
    });
    const visits = screen.getByRole("table", { name: "Ziyaretler" });
    expect(within(visits).getByRole("row", { name: "Sayfa ziyareti 1.234" })).toBeInTheDocument();
    expect(within(visits).getByRole("row", { name: "QR'dan gelen ziyaret 5" })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: "Rehber 7" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "CSV indir" })).toHaveAttribute("href", "/indir.csv");
  });

  it("seçili aralığı işaretler, aralıklar adrestedir", () => {
    view(EMPTY, "30");
    const ranges = screen.getByRole("navigation", { name: "Zaman aralığı" });
    expect(within(ranges).getByRole("link", { current: true })).toHaveTextContent("30 gün");
    expect(within(ranges).getByRole("link", { name: "Tümü" })).toHaveAttribute(
      "href",
      "/review/collections/c1?range=all",
    );
  });

  it("veri yoksa tablo ve CSV yerine boş durum gösterir", () => {
    view(EMPTY);
    expect(screen.getByText(/Bu aralıkta ziyaret yok/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText("CSV indir")).not.toBeInTheDocument();
  });

  it("ilk 10 ürünü gösterir, gerisinin CSV'de olduğunu söyler", () => {
    const products = Array.from({ length: 12 }, (_, i) => ({
      product_id: String(i),
      name: `Ürün ${i}`,
      opens: 20 - i,
    }));
    view({ ...EMPTY, products });
    const top = screen.getByRole("table", { name: /Tamamı CSV/ });
    expect(within(top).getAllByRole("rowheader")).toHaveLength(10);
  });
});
