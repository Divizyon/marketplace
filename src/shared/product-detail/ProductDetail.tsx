import type { ReactNode } from "react";
import { formatDate } from "@/shared/format";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import type { RevisionField, RevisionFieldNextStep } from "@/shared/revision/revision-fields";
import { CopySupportEmail } from "./CopySupportEmail";
import { Gallery } from "./Gallery";
import { toVideoEmbedUrl } from "./video-embed";

// Bağlantı butonu: global stilde buton görünümlü bağlantı sınıfı yok; `button` ile aynı görünüm.
const LINK_BUTTON_STYLE = {
  display: "inline-block",
  padding: "0.5rem 1rem",
  border: "1px solid var(--border)",
  borderRadius: "0.375rem",
  background: "var(--foreground)",
  color: "var(--background)",
  textDecoration: "none",
} as const;

/**
 * ORTAK ÜRÜN DETAY BİLEŞENİ — vitrin ve inceleme önizlemesi aynı bileşeni kullanır (ADR v8 §4.3).
 * Saf bileşendir: veri çekmez, yetki bilmez. Yetki ve durum kontrolü çağıran sunucu kodundadır.
 * Hangi alanın kime gösterileceğine çağıran karar verir: verilmeyen isteğe bağlı prop'un bölümü çizilmez.
 *
 * Prop adları form alan adlarıyla aynıdır (`support_email`, `video_url`, `links`, `images`).
 */
export type ProductDetailData = {
  name: string;
  summary: string;
  description: string;
  category: string;
  maturity: Maturity | null;
  updatedAt: string;
  isArchived: boolean;
};

/** Galeri görseli. `url` kısa ömürlü imzalı URL'dir; üretilemediyse `null` ve görsel çizilmez. */
export type ProductDetailImage = { id: string; url: string | null };

/**
 * Ürün bağlantısı (`product_links` satırının gösterilen alanları). `label` bağlantı türünün görünen
 * adıdır (`link_types.label`, ör. "Canlı Demo"): verilirse butonda o yazar, ekibin girdiği başlık
 * butonun altında her zaman görünen küçük açıklama olur; erişilebilir ad "Canlı Demo – başlık"tır
 * (AC-3.2.1-01, AC-1.2.2-05; PO kararı, 9 Ara: mobilde "üzerine gelme" yok). Verilmezse butonda başlık yazar.
 */
export type ProductDetailLink = { link_type: string; title: string; url: string; label?: string };

/**
 * Ürün ekibi üyesi. Ürün Sahibi işareti bilinçli olarak YOKTUR: ziyaretçiye Ürün Sahibi bilgisi
 * dönmez (ADR v8 §2). Adı olmayan üye "Ekip üyesi" olarak gösterilir. Vitrin üye kimliği almaz
 * (`public_product_members` yalnızca rol etiketi döner, T-028); `user_id` bu yüzden isteğe bağlıdır.
 */
export type ProductDetailMember = {
  user_id?: string;
  name: string | null;
  project_role_label: string | null;
};

/**
 * Vurgulanabilen alanlar: revizyon ad kümesi, sonraki adımın adları (`images`, `links`) ve ekip.
 * `platform`, `source`, `partner_id` ve `technologies` yalnızca etiketleri verilince çizilir.
 */
export type ProductDetailHighlightField = RevisionField | RevisionFieldNextStep | "members";

export type ProductDetailProps = {
  product: ProductDetailData;
  descriptionContent?: ReactNode;
  images?: readonly ProductDetailImage[];
  links?: readonly ProductDetailLink[];
  members?: readonly ProductDetailMember[];
  video_url?: string | null;
  support_email?: string | null;
  /** Platformun görünen adı (`platforms.label`); çağıran sözlükten çözer. */
  platform_label?: string | null;
  /**
   * Kaynağın görünen adı (`sources.label`); çağıran sözlükten çözer. İnceleme önizlemesi verir
   * (AC-2.2.1-03); verilmezse satır çizilmez.
   */
  source_label?: string | null;
  /** Partnerin görünen adı (`partners.name`); partner yoksa verilmez. */
  partner_name?: string | null;
  /**
   * Teknoloji etiketlerinin görünen adları (`technologies.label`), gösterilecek sırayla; çağıran
   * sözlükten çözer. Verilmezse ya da boşsa bölüm çizilmez.
   */
  technology_labels?: readonly string[];
  highlightedFields?: readonly ProductDetailHighlightField[];
};

/**
 * Bağlantı ve video adreslerinde yalnızca https: çizilir (docs/kararlar.md · B-15); http:,
 * `javascript:` ve diğer protokoller asla.
 */
export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function Highlight({
  field,
  highlighted,
  as: Tag = "div",
  className,
  children,
}: {
  field: ProductDetailHighlightField;
  highlighted: ReadonlySet<ProductDetailHighlightField>;
  as?: "div" | "section";
  className?: string;
  children: ReactNode;
}) {
  const isHighlighted = highlighted.has(field);
  // Vurgusuz temel alanlar sarmalanmaz: vitrinin DOM'u değişmez.
  if (!isHighlighted && Tag === "div") return <>{children}</>;
  return (
    <Tag
      className={className}
      data-field={field}
      data-highlighted={isHighlighted ? "true" : undefined}
    >
      {isHighlighted ? <span className="badge">Değişti</span> : null}
      {children}
    </Tag>
  );
}

export function ProductDetail({
  product,
  descriptionContent,
  images,
  links,
  members,
  video_url,
  support_email,
  platform_label,
  source_label,
  partner_name,
  technology_labels,
  highlightedFields,
}: ProductDetailProps) {
  const highlighted = new Set(highlightedFields ?? []);
  const visibleImages =
    images?.flatMap((image) => (image.url ? [{ id: image.id, url: image.url }] : [])) ?? [];
  const safeLinks = links?.filter((link) => isHttpsUrl(link.url)) ?? [];
  // Oynatıcı adresi doğrulanmış YouTube/Loom kimliğinden üretilir; uymayan video çizilmez (AC-3.2.1-02/04).
  const videoEmbedUrl = toVideoEmbedUrl(video_url);
  const supportEmail = support_email?.trim() || null;

  return (
    <article className="stack">
      {product.isArchived ? <span className="badge">Arşiv</span> : null}
      <Highlight field="name" highlighted={highlighted}>
        <h1>{product.name}</h1>
      </Highlight>
      <Highlight field="summary" highlighted={highlighted}>
        <p>{product.summary}</p>
      </Highlight>
      <Highlight field="category" highlighted={highlighted}>
        <p className="muted">
          {product.category}
          {product.maturity ? ` · ${MATURITY_LABELS[product.maturity]}` : null} · Son güncelleme{" "}
          {formatDate(product.updatedAt)}
        </p>
      </Highlight>
      {platform_label ? (
        <Highlight field="platform" highlighted={highlighted}>
          <p>
            <span className="muted">Platform:</span> {platform_label}
          </p>
        </Highlight>
      ) : null}
      {source_label ? (
        <Highlight field="source" highlighted={highlighted}>
          <p>
            <span className="muted">Kaynak:</span> {source_label}
          </p>
        </Highlight>
      ) : null}
      {partner_name ? (
        <Highlight field="partner_id" highlighted={highlighted}>
          <p>
            <span className="muted">Partner:</span> {partner_name}
          </p>
        </Highlight>
      ) : null}
      {technology_labels && technology_labels.length > 0 ? (
        <Highlight field="technologies" highlighted={highlighted}>
          <div>
            <span className="muted">Teknolojiler:</span>{" "}
            <ul
              aria-label="Teknolojiler"
              style={{
                display: "inline-flex",
                flexWrap: "wrap",
                gap: "0.25rem",
                listStyle: "none",
                margin: 0,
                padding: 0,
              }}
            >
              {technology_labels.map((label) => (
                <li key={label} className="badge">
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </Highlight>
      ) : null}
      <Highlight field="description" highlighted={highlighted}>
        {descriptionContent ?? <div style={{ whiteSpace: "pre-line" }}>{product.description}</div>}
      </Highlight>

      {visibleImages.length > 0 ? (
        <Highlight field="images" highlighted={highlighted} as="section" className="stack">
          <h2>Görseller</h2>
          <Gallery images={visibleImages} productName={product.name} />
        </Highlight>
      ) : null}

      {videoEmbedUrl ? (
        <Highlight field="video_url" highlighted={highlighted} as="section" className="stack">
          <h2>Tanıtım videosu</h2>
          <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9" }}>
            <iframe
              src={videoEmbedUrl}
              title={`${product.name} tanıtım videosu`}
              loading="lazy"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
            />
          </div>
        </Highlight>
      ) : null}

      {safeLinks.length > 0 ? (
        <Highlight field="links" highlighted={highlighted} as="section" className="stack">
          <h2>Bağlantılar</h2>
          <ul
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              listStyle: "none",
              padding: 0,
            }}
          >
            {safeLinks.map((link) => {
              const text = link.label?.trim() || link.title;
              const description = text === link.title ? null : link.title;
              return (
                <li
                  key={link.link_type}
                  style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}
                >
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={description ? `${text} – ${description}` : undefined}
                    style={LINK_BUTTON_STYLE}
                  >
                    {text}
                  </a>
                  {description ? (
                    <small className="muted" aria-hidden="true">
                      {description}
                    </small>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Highlight>
      ) : null}

      {members && members.length > 0 ? (
        <Highlight field="members" highlighted={highlighted} as="section" className="stack">
          <h2>Ürün ekibi</h2>
          <ul>
            {members.map((member, index) => (
              <li key={member.user_id ?? index}>
                {member.name ?? "Ekip üyesi"}
                {member.project_role_label ? (
                  <span className="muted"> · {member.project_role_label}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </Highlight>
      ) : null}

      {supportEmail ? (
        <Highlight field="support_email" highlighted={highlighted} as="section" className="stack">
          <h2>Destek</h2>
          <CopySupportEmail email={supportEmail} />
        </Highlight>
      ) : null}
    </article>
  );
}
