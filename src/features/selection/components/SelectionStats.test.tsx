import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { AccessStatsRow } from "../stats";

const { stats } = vi.hoisted(() => ({ stats: vi.fn() }));
vi.mock("../stats", () => ({ get_access_stats: stats }));

import { SelectionStats } from "./SelectionStats";

function row(product_id: string | null, name: string, total: number, before = 0): AccessStatsRow {
  return {
    product_id,
    name,
    qr: total,
    short_link: 0,
    selection_page: 0,
    total,
    before_event: before,
    event_day: total - before,
    after_event: 0,
  };
}

async function show(rows: AccessStatsRow[]) {
  stats.mockResolvedValue({ ok: true, data: { title: "Demo Day", rows } });
  render(await SelectionStats({ selection_id: "s1" }));
}

beforeEach(() => stats.mockReset());

it("satırlar sunucunun sırasıyla; seçki sayfası ilk satır; CSV bağlantısı (AC-4.3.3)", async () => {
  await show([row(null, "Seçki sayfası", 4), row("p2", "Ürün 2", 1200), row("p1", "Ürün 1", 2)]);
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual([
    "Seçki sayfası",
    "Ürün 2",
    "Ürün 1",
  ]);
  expect(within(rows[1]).getAllByText("1.200")).not.toHaveLength(0);
  expect(screen.getByRole("link", { name: "CSV indir" })).toHaveAttribute(
    "href",
    "/review/selections/s1/stats.csv",
  );
});

it("Etkinlik öncesi sütunu yalnızca sıfırdan büyükse görünür", async () => {
  await show([row(null, "Seçki sayfası", 4), row("p1", "Ürün 1", 2)]);
  expect(screen.queryByRole("columnheader", { name: "Etkinlik öncesi" })).not.toBeInTheDocument();
});

it("etkinlik öncesi açılış varsa sütun görünür", async () => {
  await show([row(null, "Seçki sayfası", 4, 1), row("p1", "Ürün 1", 2)]);
  expect(screen.getByRole("columnheader", { name: "Etkinlik öncesi" })).toBeInTheDocument();
});

it("hiç açılış yoksa boş durum cümlesi, CSV bağlantısı yok", async () => {
  await show([row(null, "Seçki sayfası", 0), row("p1", "Ürün 1", 0)]);
  expect(screen.getByText("Seçkideki ürünler henüz açılmadı.")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "CSV indir" })).not.toBeInTheDocument();
});

it("okuma hatasında hata kutusu", async () => {
  stats.mockResolvedValue({ ok: false, error: "Seçki bilgileri şu anda okunamıyor." });
  render(await SelectionStats({ selection_id: "s1" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Seçki bilgileri şu anda okunamıyor.");
});

it("başlığa tıklayınca o sütuna göre sıralar; aria-sort etkin sütunu ve yönü gösterir (AC-4.3.3-01)", async () => {
  const qr = (id: string, name: string, total: number, qr_count: number) => ({
    ...row(id, name, total),
    qr: qr_count,
  });
  await show([row(null, "Seçki sayfası", 4), qr("p1", "Ürün 1", 9, 1), qr("p2", "Ürün 2", 3, 3)]);
  const names = () =>
    screen
      .getAllByRole("row")
      .slice(1)
      .map((r) => within(r).getByRole("rowheader").textContent);
  const header = (name: string) => screen.getByRole("columnheader", { name });

  expect(header("Toplam")).toHaveAttribute("aria-sort", "descending");
  expect(header("QR")).not.toHaveAttribute("aria-sort");
  expect(names()).toEqual(["Seçki sayfası", "Ürün 1", "Ürün 2"]);

  fireEvent.click(screen.getByRole("button", { name: "QR" }));
  expect(header("QR")).toHaveAttribute("aria-sort", "descending");
  expect(header("Toplam")).not.toHaveAttribute("aria-sort");
  expect(names()).toEqual(["Seçki sayfası", "Ürün 2", "Ürün 1"]);

  fireEvent.click(screen.getByRole("button", { name: "QR" }));
  expect(header("QR")).toHaveAttribute("aria-sort", "ascending");
  expect(names()).toEqual(["Seçki sayfası", "Ürün 1", "Ürün 2"]);
});
