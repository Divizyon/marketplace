import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { formatDateTime } from "../format";
import { ResubmissionNotice } from "./ResubmissionNotice";

const UNPUBLISHED_AT = "2026-12-05T09:15:00Z";
const REJECTED_AT = "2026-11-20T21:30:00Z";

describe("ResubmissionNotice", () => {
  it("yeniden gönderim değilse hiçbir şey çizmez", () => {
    const { container } = render(<ResubmissionNotice info={{ is_resubmission: false }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("kaldırma gerekçesini ve tarih-saatini, önceki geri çevirmeleri gösterir", () => {
    render(
      <ResubmissionNotice
        info={{
          is_resubmission: true,
          unpublish: { reason: "Bağlantılar çalışmıyor.", unpublished_at: UNPUBLISHED_AT },
          rejections: [{ reason: "Açıklama yetersiz.", rejected_at: REJECTED_AT }],
        }}
      />,
    );

    const section = screen.getByRole("region", { name: "Yeniden gönderim" });
    expect(within(section).getByText("Bağlantılar çalışmıyor.")).toBeInTheDocument();
    expect(within(section).getByText(formatDateTime(UNPUBLISHED_AT))).toHaveAttribute(
      "datetime",
      UNPUBLISHED_AT,
    );
    expect(
      within(section).getByRole("heading", { name: "Önceki geri çevirmeler" }),
    ).toBeInTheDocument();
    expect(within(section).getByText("Açıklama yetersiz.")).toBeInTheDocument();
  });

  it("gerekçeyi düz metin olarak gösterir, HTML çalıştırmaz", () => {
    const reason = "<b>kalın</b><script>alert(1)</script>";
    const { container } = render(
      <ResubmissionNotice
        info={{
          is_resubmission: true,
          unpublish: { reason, unpublished_at: UNPUBLISHED_AT },
          rejections: [],
        }}
      />,
    );
    expect(screen.getByText(reason)).toBeInTheDocument();
    expect(container.querySelector("b, script")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Önceki geri çevirmeler" })).toBeNull();
  });

  it("kayıt eksikse yer tutucu metin gösterir", () => {
    render(
      <ResubmissionNotice
        info={{
          is_resubmission: true,
          unpublish: null,
          rejections: [{ reason: null, rejected_at: REJECTED_AT }],
        }}
      />,
    );
    expect(screen.getByText("Kaldırma kaydı bulunamadı.")).toBeInTheDocument();
    expect(screen.getByText("Gerekçe kayıtlı değil.")).toBeInTheDocument();
  });
});

describe("formatDateTime", () => {
  it("UTC zamanı Europe/Istanbul saatiyle gösterir", () => {
    // 21:30 UTC = 00:30 İstanbul (UTC+3), ertesi gün.
    expect(formatDateTime(REJECTED_AT)).toContain("00:30");
    expect(formatDateTime(REJECTED_AT)).toContain("21");
  });
});
