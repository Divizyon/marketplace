import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { REVISION_FIELDS } from "@/shared/revision/revision-fields";
import { RevisionStatusNotice } from "./RevisionStatusNotice";

const DECISION = {
  actor_id: "00000000-0000-4000-8000-0000000000bb",
  at: "2026-12-08T11:05:00.123456+00:00",
};
const REJECTION = { reason: "Özet ürünü anlatmıyor.", fields: ["summary"], decision: DECISION };

describe("RevisionStatusNotice", () => {
  it("açık revizyon yoksa yalnızca 'Yayında' rozeti", () => {
    render(<RevisionStatusNotice openRevisionStatus={null} lastRejection={null} />);
    expect(screen.getByText("Yayında")).toBeInTheDocument();
    expect(screen.queryByText("Güncelleme incelemede")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("pending revizyonda 'Güncelleme incelemede' rozeti (AC-1.1.5-03)", () => {
    render(<RevisionStatusNotice openRevisionStatus="pending" lastRejection={null} />);
    expect(screen.getByText("Yayında")).toBeInTheDocument();
    expect(screen.getByText("Güncelleme incelemede")).toBeInTheDocument();
  });

  it("draft revizyonda 'Güncelleme incelemede' rozeti çıkmaz", () => {
    render(<RevisionStatusNotice openRevisionStatus="draft" lastRejection={null} />);
    expect(screen.queryByText("Güncelleme incelemede")).not.toBeInTheDocument();
  });

  it("açık revizyon yokken son ret gerekçesi ve alanları gösterilir (AC-1.1.5-04)", () => {
    render(<RevisionStatusNotice openRevisionStatus={null} lastRejection={REJECTION} />);
    expect(screen.getByRole("heading", { name: "Güncelleme geri çevrildi" })).toBeInTheDocument();
    expect(screen.getByText("Özet ürünü anlatmıyor.")).toBeInTheDocument();
    expect(screen.getByText("Özet")).toBeInTheDocument();
    // Kim ve ne zaman (AC-2.3.2-03); saat Europe/Istanbul.
    expect(screen.getByText(/Geri çeviren: Program Ekibi/)).toBeInTheDocument();
    expect(screen.getByText(/14:05/)).toBeInTheDocument();
  });

  it.each(["draft", "pending"] as const)(
    "%s revizyon açıkken ret bildirimi gizlenir (AC-2.4.1-04)",
    (status) => {
      render(<RevisionStatusNotice openRevisionStatus={status} lastRejection={REJECTION} />);
      expect(screen.queryByText("Güncelleme geri çevrildi")).not.toBeInTheDocument();
      expect(screen.queryByText("Özet ürünü anlatmıyor.")).not.toBeInTheDocument();
    },
  );

  it("REVISION_FIELDS'in her anahtarı Türkçe etiketle görünür (etiket haritası uyumu)", () => {
    render(
      <RevisionStatusNotice
        openRevisionStatus={null}
        lastRejection={{ reason: "Tümü.", fields: [...REVISION_FIELDS], decision: null }}
      />,
    );
    for (const field of REVISION_FIELDS) {
      expect(screen.queryByText(field)).not.toBeInTheDocument();
    }
    expect(screen.getAllByRole("listitem")).toHaveLength(REVISION_FIELDS.length);
  });
});
