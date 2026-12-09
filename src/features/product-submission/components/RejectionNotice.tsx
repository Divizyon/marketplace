// Gerekçe düz metin olarak gösterilir, HTML çalıştırılmaz (AGENTS.md · Mimari ve güvenlik).
// TODO(varsayım): rejected_fields değerleri products kolon adları sayılır; ADR v8'de farklıysa yalnızca bu harita güncellenir.
const FIELD_LABELS: Record<string, string> = {
  name: "Ad",
  summary: "Özet",
  description: "Açıklama",
  category: "Kategori",
  platform: "Platform",
  source: "Kaynak",
  slug: "Sayfa adresi",
  partner_id: "Partner",
  technologies: "Teknoloji etiketleri",
  maturity: "Olgunluk seviyesi",
  support_email: "Destek e-postası",
  video_url: "Tanıtım videosu",
  images: "Görseller",
  links: "Bağlantılar",
};

type Props = {
  reason: string;
  fields: string[] | null;
  /** Başlık; verilmezse "Ürün geri çevrildi". Revizyon için "Güncelleme geri çevrildi" (T-006). */
  title?: string;
};

/** Saf bileşen: Program Ekibi'nin ret gerekçesi ve işaretlenen alanlar (AC-1.1.2-03). */
export function RejectionNotice({ reason, fields, title = "Ürün geri çevrildi" }: Props) {
  return (
    <section role="alert" aria-labelledby="rejection-title" className="alert stack">
      <h2 id="rejection-title">{title}</h2>
      <p style={{ whiteSpace: "pre-wrap" }}>{reason}</p>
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
    </section>
  );
}
