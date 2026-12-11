import { Notice } from "@/shared/ui/Notice";
import { rejectionActorLabel } from "../status-bar";
import type { RejectionDecision } from "../types";
import notice from "./notice.module.css";

// Gerekçe düz metin olarak gösterilir, HTML çalıştırılmaz (AGENTS.md · Mimari ve güvenlik, AC-2.3.2-02).
// TODO(varsayım): rejected_fields değerleri products kolon adları sayılır; ADR v8'de farklıysa yalnızca bu harita güncellenir.
const FIELD_LABELS: Record<string, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platform: "Platform",
  platforms: "Platform",
  source: "Kaynak",
  sprint_id: "Sprint",
  slug: "Sayfa adresi",
  partner_id: "Partner",
  technologies: "Teknoloji etiketleri",
  maturity: "Olgunluk seviyesi",
  support_email: "Destek e-postası",
  video_url: "Tanıtım videosu",
  images: "Görseller",
  links: "Bağlantılar",
};

/** Zamanlar UTC saklanır, Europe/Istanbul gösterilir (AGENTS.md · İsimlendirme). */
const decidedAtFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

type Props = {
  reason: string;
  fields: string[] | null;
  /** Kim ve ne zaman (activity_log); kayıt yoksa satır gösterilmez. */
  decision?: RejectionDecision | null;
  /** Başlık; verilmezse "Ürün geri çevrildi". Revizyon için "Güncelleme geri çevrildi" (T-006). */
  title?: string;
};

/**
 * Saf bileşen: Program Ekibi'nin ret gerekçesi, işaretlenen alanlar (AC-1.1.2-03) ve kimin ne
 * zaman geri çevirdiği (AC-2.3.2-03).
 */
export function RejectionNotice({ reason, fields, decision, title = "Ürün geri çevrildi" }: Props) {
  return (
    <Notice
      tone="error"
      role="alert"
      aria-labelledby="rejection-title"
      title={
        <h2 id="rejection-title" className={notice.heading}>
          {title}
        </h2>
      }
    >
      {decision ? (
        <p>
          Geri çeviren: {rejectionActorLabel(decision)} ·{" "}
          <time dateTime={decision.at}>{decidedAtFormatter.format(new Date(decision.at))}</time>
        </p>
      ) : null}
      <p className={notice.pre}>{reason}</p>
      {fields && fields.length > 0 ? (
        <div>
          <p>İşaretlenen alanlar:</p>
          <ul>
            {fields.map((f) => (
              <li key={f}>{FIELD_LABELS[f] ?? f}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </Notice>
  );
}
