import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import badge from "@/shared/ui/badge.module.css";
import { FORM_ANCHOR } from "../status-bar";
import type { StatusBarData } from "../types";
import { StatusBar } from "./StatusBar";

// Sentetik veri; zamanlar UTC, Europe/Istanbul olarak gösterilir.
const AT = "2026-12-03T21:30:00+00:00"; // İstanbul: 4 Ara 2026
const AT_TEXT = /4 Ara 2026/;

const base: StatusBarData = {
  status: "draft",
  last_action_at: AT,
  rejection: null,
  unpublish: null,
  revision: null,
  archive_notice: null,
};
const bar = (over: Partial<StatusBarData>) => render(<StatusBar data={{ ...base, ...over }} />);

describe("StatusBar · ana akış (AC-2.4.1-01/02)", () => {
  it("üç aşamayı sırayla gösterir", () => {
    bar({});
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toHaveLength(3);
    expect(items[0]).toContain("Taslak");
    expect(items[1]).toContain("İnceleme Bekliyor");
    expect(items[2]).toContain("Yayında");
  });

  it.each([
    ["draft", "Taslak"],
    ["pending_review", "İnceleme Bekliyor"],
    ["published", "Yayında"],
  ] as const)("%s: yalnızca '%s' aktif aşamadır, son işlem tarihiyle", (status, label) => {
    bar({ status });
    const active = screen
      .getAllByRole("listitem")
      .filter((li) => li.getAttribute("aria-current") === "step");
    expect(active).toHaveLength(1);
    expect(active[0]).toHaveTextContent(label);
    expect(active[0]).toHaveTextContent("Şu an");
    expect(active[0]).toHaveTextContent(AT_TEXT);
  });

  it("geçilen aşama 'Tamamlandı', gelecek aşama 'Bekliyor' der (renk tek başına değil)", () => {
    bar({ status: "pending_review" });
    const [draft, , published] = screen.getAllByRole("listitem");
    expect(draft).toHaveTextContent("Tamamlandı");
    expect(published).toHaveTextContent("Bekliyor");
  });

  it("son işlem kaydı yoksa tarih gösterilmez", () => {
    bar({ status: "draft", last_action_at: null });
    expect(screen.queryByText(/Son işlem/)).not.toBeInTheDocument();
  });

  it("arşivlenmiş ürün yan durum rozeti alır, aktif aşama yoktur", () => {
    bar({ status: "archived" });
    expect(screen.getByText("Arşivlendi", { selector: `.${badge.badge}` })).toBeInTheDocument();
    expect(
      screen.getAllByRole("listitem").some((li) => li.getAttribute("aria-current") === "step"),
    ).toBe(false);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("StatusBar · arşivlenen ürünün korunan güncellemesi (AC-2.5.1-04)", () => {
  it("bildirimi ve arşivlenme tarihini gösterir", () => {
    bar({ status: "archived", archive_notice: { at: AT } });
    const notice = screen.getByRole("status");
    expect(within(notice).getByText("Ürün arşivlendi")).toBeInTheDocument();
    expect(notice).toHaveTextContent("Taslak olarak korunuyor");
    expect(notice).toHaveTextContent(AT_TEXT);
  });

  it("korunan güncelleme yoksa bildirim çıkmaz", () => {
    bar({ status: "archived" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("StatusBar · geri çevrilmiş taslak (AC-2.4.1-03)", () => {
  it("Taslak aşamasında 'Geri Çevrildi' etiketi ve gerekçe gösterilir", () => {
    bar({ rejection: { reason: "Açıklama yetersiz.", fields: ["summary"], decision: null } });
    expect(screen.getByText("Geri Çevrildi")).toBeInTheDocument();
    expect(screen.getByText("Açıklama yetersiz.")).toBeInTheDocument();
    expect(screen.getByText("Özet")).toBeInTheDocument();
    // Etiket aktif aşama olan Taslak'ın içindedir.
    const active = screen
      .getAllByRole("listitem")
      .find((li) => li.getAttribute("aria-current") === "step");
    expect(within(active as HTMLElement).getByText("Geri Çevrildi")).toBeInTheDocument();
  });

  it("gerekçe düz metindir: HTML çalışmaz", () => {
    const { container } = bar({
      rejection: { reason: "<b>kalın</b>", fields: null, decision: null },
    });
    expect(screen.getByText("<b>kalın</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });

  it("ret notu kimin ve ne zaman geri çevirdiğini gösterir (AC-2.3.2-03)", () => {
    bar({
      rejection: {
        reason: "Açıklama yetersiz.",
        fields: null,
        decision: { actor_id: "00000000-0000-4000-8000-0000000000bb", at: "2026-12-08T11:05:00Z" },
      },
    });
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(/Geri çeviren: Program Ekibi/)).toHaveTextContent(/14:05/);
  });

  it("gerekçesiz taslakta 'Geri Çevrildi' çıkmaz", () => {
    bar({});
    expect(screen.queryByText("Geri Çevrildi")).not.toBeInTheDocument();
  });
});

describe("StatusBar · yayındaki ürünün güncellemesi (AC-2.4.1-04)", () => {
  it("revizyon pending: ürün Yayında kalır, 'Güncelleme incelemede' ayrı bölümde", () => {
    bar({ status: "published", revision: { open_status: "pending", last_rejection: null } });
    expect(screen.getAllByRole("listitem")[2]).toHaveAttribute("aria-current", "step");
    const section = screen.getByRole("region", { name: "Güncelleme" });
    expect(within(section).getByText("Güncelleme incelemede")).toBeInTheDocument();
  });

  it("reddedilmiş revizyon: ret gerekçesi düz metin, ürün Yayında kalır", () => {
    bar({
      status: "published",
      revision: {
        open_status: null,
        last_rejection: { reason: "<i>Özet yetersiz.</i>", fields: ["summary"], decision: null },
      },
    });
    const section = screen.getByRole("region", { name: "Güncelleme" });
    expect(within(section).getByText("Güncelleme geri çevrildi")).toBeInTheDocument();
    expect(within(section).getByText("<i>Özet yetersiz.</i>")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[2]).toHaveAttribute("aria-current", "step");
  });

  it("gösterilecek güncelleme yoksa bölüm çıkmaz", () => {
    bar({ status: "published", revision: null });
    expect(screen.queryByRole("region", { name: "Güncelleme" })).not.toBeInTheDocument();
  });
});

describe("StatusBar · yayından kaldırma uyarısı (AC-2.4.2-01/02)", () => {
  const unpublished = {
    status: "unpublished" as const,
    unpublish: { reason: "Lisans ihlali.\nAyrıntı: <script>x</script>", at: AT },
  };

  it("yan durum rozeti, uyarı, gerekçe (düz metin) ve kaldırma tarihi gösterilir", () => {
    const { container } = bar(unpublished);
    expect(
      screen.getByText("Yayından Kaldırıldı", { selector: `.${badge.badge}` }),
    ).toBeInTheDocument();
    const alert = screen.getByRole("alert", { name: "Ürün yayından kaldırıldı" });
    expect(alert).toHaveTextContent("Lisans ihlali.");
    expect(alert).toHaveTextContent("<script>x</script>");
    expect(container.querySelector("script")).toBeNull();
    expect(alert).toHaveTextContent(/Kaldırılma tarihi: 4 Ara 2026/);
  });

  it("'Düzenleyip Tekrar Gönder' aynı sayfadaki forma çapa verir", () => {
    bar(unpublished);
    expect(screen.getByRole("link", { name: "Düzenleyip Tekrar Gönder" })).toHaveAttribute(
      "href",
      `#${FORM_ANCHOR}`,
    );
  });

  it("gerekçe boşsa bunu söyler; kaldırma tarihi yoksa tarih satırı çıkmaz", () => {
    bar({ status: "unpublished", unpublish: { reason: "  ", at: null } });
    expect(screen.getByText("Gerekçe belirtilmemiş.")).toBeInTheDocument();
    expect(screen.queryByText(/Kaldırılma tarihi/)).not.toBeInTheDocument();
  });

  it("diğer durumlarda uyarı ve buton çıkmaz", () => {
    bar({ status: "draft" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Düzenleyip Tekrar Gönder" }),
    ).not.toBeInTheDocument();
  });
});
