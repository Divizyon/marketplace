// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { DeletedDraftEntry } from "../deleted-drafts-queries";
import { DeletedDraftsSection } from "./DeletedDraftsSection";

afterEach(cleanup);

describe("DeletedDraftsSection", () => {
  it("silinen taslak yoksa bölümü hiç çizmez", () => {
    const { container } = render(<DeletedDraftsSection entries={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("ürün adı, silen kişi ve tarih bilgisini tabloda gösterir", () => {
    const entries: DeletedDraftEntry[] = [
      {
        product_id: "p-1",
        product_name: "Kampüs Haritası",
        deleted_by_name: "Ayşe Test",
        deleted_by_is_masked: false,
        deleted_at: "2026-12-17T11:00:00Z",
      },
      {
        product_id: "p-2",
        product_name: null,
        deleted_by_name: null,
        deleted_by_is_masked: false,
        deleted_at: "2026-12-16T09:30:00Z",
      },
      {
        product_id: "p-3",
        product_name: "Boş Aktörlü Taslak",
        deleted_by_name: "   ",
        deleted_by_is_masked: false,
        deleted_at: "2026-12-15T08:00:00Z",
      },
      {
        product_id: "p-4",
        product_name: "Maskeli Taslak",
        deleted_by_name: "RPC Maskeli Etiketi",
        deleted_by_is_masked: true,
        deleted_at: "2026-12-14T08:00:00Z",
      },
    ];

    render(<DeletedDraftsSection entries={entries} />);

    expect(screen.getByRole("heading", { name: "Silinen taslaklar" })).toBeTruthy();
    expect(screen.getByText("Kampüs Haritası")).toBeTruthy();
    expect(screen.getByText("Ayşe Test")).toBeTruthy();
    expect(screen.getByText("(Adsız taslak)")).toBeTruthy();
    expect(screen.getAllByText("Bilinmeyen kullanıcı")).toHaveLength(2);
    expect(screen.getByText("RPC Maskeli Etiketi")).toBeTruthy();
    expect(document.querySelectorAll("time")).toHaveLength(4);
    expect(document.querySelector("time")?.getAttribute("dateTime")).toBe("2026-12-17T11:00:00Z");
  });
});
