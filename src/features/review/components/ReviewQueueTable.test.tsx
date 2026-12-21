import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ReviewQueueItem } from "../queue-types";
import { ReviewQueueTable } from "./ReviewQueueTable";

const items: ReviewQueueItem[] = [
  {
    key: "product:00000000-0000-4000-8000-000000000001",
    kind: "new_submission",
    productId: "00000000-0000-4000-8000-000000000001",
    revisionId: null,
    name: "İlk Başvuru",
    ownerUserId: "00000000-0000-4000-8000-000000000101",
    ownerName: "Ada Kaya",
    submittedAt: "2026-12-01T09:00:00Z",
    maturity: "beta",
    sourceCode: "program",
    sourceLabel: "Program",
    sprintId: 4,
    sprintLabel: "Sprint 4",
    productStatus: "pending_review",
  },
  {
    key: "revision:00000000-0000-4000-8000-000000000022",
    kind: "revision",
    productId: "00000000-0000-4000-8000-000000000002",
    revisionId: "00000000-0000-4000-8000-000000000022",
    name: "Güncellenen Ürün",
    ownerUserId: null,
    ownerName: null,
    submittedAt: "2026-12-02T22:30:00Z",
    maturity: null,
    sourceCode: null,
    sourceLabel: null,
    sprintId: null,
    sprintLabel: null,
    productStatus: "published",
  },
];

describe("ReviewQueueTable", () => {
  it("AC-03 / AC-04: sütunları, Ürün Sahibi'ni, revizyon belirtecini ve /review/[id] linkini gösterir", () => {
    render(<ReviewQueueTable items={items} />);

    expect(screen.getByRole("columnheader", { name: "Ürün adı" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Ürün Sahibi" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /başvuran ekip/i })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Gönderim tarihi" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Olgunluk" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Kaynak" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Kayıt durumu" })).toBeInTheDocument();
    // TS-F2.1-005: Sprint sütunu Kaynak ile Kayıt durumu arasında (PO kararı 10 Ara)
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Ürün adı",
      "Ürün Sahibi",
      "Gönderim tarihi",
      "Olgunluk",
      "Kaynak",
      "Sprint",
      "Kayıt durumu",
    ]);

    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(3);

    const newRow = rows[1];
    expect(within(newRow).getByRole("link", { name: "İlk Başvuru" })).toHaveAttribute(
      "href",
      "/review/00000000-0000-4000-8000-000000000001",
    );
    expect(within(newRow).getByText("Ada Kaya")).toBeInTheDocument();
    expect(within(newRow).getByText("Beta")).toBeInTheDocument();
    expect(within(newRow).getByText("Program")).toBeInTheDocument();
    expect(within(newRow).getAllByRole("cell")[5]).toHaveTextContent("Sprint 4");
    expect(within(newRow).getByText("İnceleme Bekliyor")).toBeInTheDocument();
    expect(within(newRow).queryByText("Güncelleme incelemede")).not.toBeInTheDocument();

    const revRow = rows[2];
    expect(within(revRow).getByRole("link", { name: "Güncellenen Ürün" })).toHaveAttribute(
      "href",
      "/review/00000000-0000-4000-8000-000000000002",
    );
    expect(within(revRow).getByText("Yayında")).toBeInTheDocument();
    expect(within(revRow).getByText("Güncelleme incelemede")).toBeInTheDocument();
    // Sprint bilgisi yoksa "—"
    expect(within(revRow).getAllByRole("cell")[5]).toHaveTextContent("—");
    // Sahip adı okunamazsa "—" gösterilir
    expect(within(revRow).getAllByText("—").length).toBeGreaterThan(0);
    // 2026-12-02T22:30:00Z -> Europe/Istanbul'da 3 Ara 2026
    expect(within(revRow).getByText(/3 Ara 2026/)).toBeInTheDocument();
  });

  it('"Kendi ekibiniz" rozeti yalnız isOwnTeam satırında, PO metniyle (PO 10 Ara)', () => {
    render(<ReviewQueueTable items={[{ ...items[0], isOwnTeam: true }, items[1]]} />);
    const rows = screen.getAllByRole("row").slice(1);
    const badge = within(rows[0]).getByText("Kendi ekibiniz");
    expect(badge).toHaveAttribute("title", "Kendi ekibinizin ürünü için karar veremezsiniz");
    expect(within(rows[1]).queryByText("Kendi ekibiniz")).toBeNull();
  });
});

describe("ReviewQueueTable · Diğer (CU-z8r3fee69f)", () => {
  const many = Array.from({ length: 9 }, (_, index) => ({
    ...items[0]!,
    key: `product:${index}`,
    productId: `00000000-0000-4000-8000-00000000010${index}`,
    name: `Başvuru ${index + 1}`,
  }));

  it("ilk 5 satırı gösterir, kalanı Diğer (4) ile açar", async () => {
    render(<ReviewQueueTable items={many} />);
    expect(screen.getAllByRole("link", { name: /^Başvuru/ })).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "4 başvuru daha göster" }));
    expect(screen.getAllByRole("link", { name: /^Başvuru/ })).toHaveLength(9);
  });

  it("5 satır ve azında düğme yok", () => {
    render(<ReviewQueueTable items={many.slice(0, 5)} />);
    expect(screen.queryByRole("button", { name: /daha göster/ })).toBeNull();
  });
});
