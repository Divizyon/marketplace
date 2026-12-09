import type { ReactNode } from "react";
import { formatDate } from "@/shared/format";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import type { RevisionField, RevisionFieldNextStep } from "@/shared/revision/revision-fields";
import { Gallery } from "./Gallery";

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

/** Ürün bağlantısı (`product_links` satırının gösterilen alanları). */
export type ProductDetailLink = { link_type: string; title: string; url: string };

/**
 * Ürün ekibi üyesi. Ürün Sahibi işareti bilinçli olarak YOKTUR: ziyaretçiye Ürün Sahibi bilgisi
 * dönmez (ADR v8 §2). Adı olmayan üye "Ekip üyesi" olarak gösterilir.
 */
export type ProductDetailMember = {
  user_id: string;
  name: string | null;
  project_role_label: string | null;
};

/**
 * Vurgulanabilen alanlar: revizyon ad kümesi, sonraki adımın adları (`images`, `links`) ve ekip.
 * ProductDetail'in göstermediği alanlar (`source`, `technologies`) kabul edilir ama vurgulanacak
 * bölümleri olmadığı için yok sayılır. `platform` ve `partner_id` yalnızca etiketleri verilince çizilir.
 */
export type ProductDetailHighlightField = RevisionField | RevisionFieldNextStep | "members";

export type ProductDetailProps = {
  product: ProductDetailData;
  images?: readonly ProductDetailImage[];
  links?: readonly ProductDetailLink[];
  members?: readonly ProductDetailMember[];
  video_url?: string | null;
  support_email?: string | null;
  /** Platformun görünen adı (`platforms.label`); çağıran sözlükten çözer. */
  platform_label?: string | null;
  /** Partnerin görünen adı (`partners.name`); partner yoksa verilmez. */
  partner_name?: string | null;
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
  images,
  links,
  members,
  video_url,
  support_email,
  platform_label,
  partner_name,
  highlightedFields,
}: ProductDetailProps) {
  const highlighted = new Set(highlightedFields ?? []);
  const visibleImages =
    images?.flatMap((image) => (image.url ? [{ id: image.id, url: image.url }] : [])) ?? [];
  const safeLinks = links?.filter((link) => isHttpsUrl(link.url)) ?? [];
  const safeVideoUrl = video_url && isHttpsUrl(video_url) ? video_url : null;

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
      {partner_name ? (
        <Highlight field="partner_id" highlighted={highlighted}>
          <p>
            <span className="muted">Partner:</span> {partner_name}
          </p>
        </Highlight>
      ) : null}
      <Highlight field="description" highlighted={highlighted}>
        {/* TODO: Markdown kütüphanesi seçilince güvenli alt kümeyle HTML'e çevrilecek (ADR v8 §4.1).
            O zamana kadar düz metin: ham HTML ve betik asla çalıştırılmaz. */}
        <div style={{ whiteSpace: "pre-line" }}>{product.description}</div>
      </Highlight>

      {visibleImages.length > 0 ? (
        <Highlight field="images" highlighted={highlighted} as="section" className="stack">
          <h2>Görseller</h2>
          <Gallery images={visibleImages} productName={product.name} />
        </Highlight>
      ) : null}

      {safeVideoUrl ? (
        <Highlight field="video_url" highlighted={highlighted} as="section" className="stack">
          <h2>Tanıtım videosu</h2>
          <p>
            <a href={safeVideoUrl} target="_blank" rel="noopener noreferrer">
              Videoyu izle
            </a>
          </p>
        </Highlight>
      ) : null}

      {safeLinks.length > 0 ? (
        <Highlight field="links" highlighted={highlighted} as="section" className="stack">
          <h2>Bağlantılar</h2>
          <ul>
            {safeLinks.map((link) => (
              <li key={link.link_type}>
                <a href={link.url} target="_blank" rel="noopener noreferrer">
                  {link.title}
                </a>
              </li>
            ))}
          </ul>
        </Highlight>
      ) : null}

      {members && members.length > 0 ? (
        <Highlight field="members" highlighted={highlighted} as="section" className="stack">
          <h2>Ürün ekibi</h2>
          <ul>
            {members.map((member) => (
              <li key={member.user_id}>
                {member.name ?? "Ekip üyesi"}
                {member.project_role_label ? (
                  <span className="muted"> · {member.project_role_label}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </Highlight>
      ) : null}

      {support_email ? (
        <Highlight field="support_email" highlighted={highlighted} as="section" className="stack">
          <h2>Destek</h2>
          <p>
            <a href={`mailto:${support_email}`}>{support_email}</a>
          </p>
        </Highlight>
      ) : null}
    </article>
  );
}
