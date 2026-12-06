import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ReviewQueueItem } from "../types";
import { ReviewQueueTable } from "./ReviewQueueTable";

const items: ReviewQueueItem[] = [
  {
    key: "product:00000000-0000-4000-8000-000000000001",
    kind: "new_submission",
    productId: "00000000-0000-4000-8000-000000000001",
    revisionId: null,
    name: "İlk Başvuru",
    applicantName: "Ada Kaya",
    submittedAt: "2026-12-01T09:00:00Z",
    maturity: "beta",
    sourceCode: "program",
    sourceLabel: "Program",
    productStatus: "pending_review",
  },
  {
    key: "revision:00000000-0000-4000-8000-000000000022",
    kind: "revision",
    productId: "00000000-0000-4000-8000-000000000002",
    revisionId: "00000000-0000-4000-8000-000000000022",
    name: "Güncellenen Ürün",
    applicantName: null,
    submittedAt: "2026-12-02T22:30:00Z",
    maturity: null,
    sourceCode: null,
    sourceLabel: null,
    productStatus: "published",
  },
];

describe("ReviewQueueTable", () => {
  it("AC-03 / AC-04: sütunları, Ürün Sahibi varsayımını, revizyon belirtecini ve /review/[id] linkini gösterir", () => {
    render(<ReviewQueueTable items={items} />);

    expect(screen.getByRole("columnheader", { name: "Ürün adı" })).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Başvuran ekip (Ürün Sahibi)" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Gönderim tarihi" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Olgunluk" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Kaynak" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Kayıt durumu" })).toBeInTheDocument();
    // VARSAYIM: Sprint sütunu gizli (products.sprint_id yok)
    expect(screen.queryByRole("columnheader", { name: /sprint/i })).not.toBeInTheDocument();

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
    expect(within(newRow).getByText("İnceleme Bekliyor")).toBeInTheDocument();
    expect(within(newRow).queryByText("Güncelleme incelemede")).not.toBeInTheDocument();

    const revRow = rows[2];
    expect(within(revRow).getByRole("link", { name: "Güncellenen Ürün" })).toHaveAttribute(
      "href",
      "/review/00000000-0000-4000-8000-000000000002",
    );
    expect(within(revRow).getByText("Yayında")).toBeInTheDocument();
    expect(within(revRow).getByText("Güncelleme incelemede")).toBeInTheDocument();
    // 2026-12-02T22:30:00Z -> Europe/Istanbul'da 3 Ara 2026
    expect(within(revRow).getByText(/3 Ara 2026/)).toBeInTheDocument();
  });
});
