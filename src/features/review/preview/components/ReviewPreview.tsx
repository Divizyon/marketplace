import { formatDate } from "@/shared/format";
import { ProductCard } from "@/shared/product-card/ProductCard";
import { ProductDetail } from "@/shared/product-detail/ProductDetail";
import { PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import ui from "@/shared/ui/layout.module.css";
import { fieldsNotOnPage } from "../revision-preview";
import type { ReviewPreviewData } from "../types";
import { ReviewActions, type DecisionSubject } from "./ReviewActions";
import styles from "./ReviewPreview.module.css";
import { ReviewSidePanel } from "./ReviewSidePanel";

/**
 * İnceleme önizlemesi (US-2.2.1). Saf bileşen: veri çekmez, yetki bilmez (yetki queries.ts'te).
 * Kart ve ürün sayfası vitrinle aynı ortak bileşenlerdir (shared/product-card, shared/product-detail).
 */
export function ReviewPreview({ preview }: { preview: ReviewPreviewData }) {
  const { product, content, state, revision } = preview;
  const hasVisibleImages = preview.images.some(({ url }) => Boolean(url));

  return (
    <div className={ui.stack_loose}>
      <header className={ui.stack}>
        <h1>İnceleme önizlemesi{product.name ? `: ${product.name}` : null}</h1>
        <p className={ui.lead}>
          {state.kind === "revision" ? "Yayındaki ürünün güncellemesi" : "İlk yayın başvurusu"} ·{" "}
          {PRODUCT_STATUS_LABELS[product.status]}
          {revision?.submitted_at ? ` · Gönderim ${formatDate(revision.submitted_at)}` : null}
        </p>
        <ReviewActions
          subject={decisionSubject(preview)}
          notice={state.notice}
          own_team={state.own_team === true}
        />
      </header>

      <div className={styles.layout}>
        <div className={ui.stack_loose}>
          <section aria-labelledby="preview-card-heading" className={ui.stack}>
            <h2 id="preview-card-heading">Vitrin kartı</h2>
            {/* Vitrinde kart bir bağlantıdır; önizlemede bağlantısız kapsayıcı kullanılır. */}
            <div className={styles.card_frame}>
              <ProductCard
                product={{
                  name: content.name ?? "",
                  summary: content.summary ?? "",
                  category: content.category ?? "",
                  maturity: product.maturity,
                }}
              />
            </div>
          </section>

          <section aria-labelledby="preview-detail-heading" className={ui.stack}>
            <h2 id="preview-detail-heading">Ziyaretçinin göreceği sayfa</h2>
            {/* Ürün ekibi (members) verilmez: ekip adlarının ziyaretçiye görünürlüğü açık konu
                (Profil görünürlük izni, AGENTS.md · Açık konular).
                Sprint alanı şemaya eklenene kadar gizli (PO kararı 7 Ara; T-013, T-018, T-019 için
                aynı). AC'den çıkarılmadı. */}
            <ProductDetail
              product={{
                name: content.name ?? "",
                summary: content.summary ?? "",
                description: content.description ?? "",
                category: content.category ?? "",
                maturity: product.maturity,
                updatedAt: product.updated_at,
                isArchived: product.status === "archived",
              }}
              images={preview.images.map((image) => ({ id: image.id, url: image.url }))}
              links={preview.links.map((link) => ({
                link_type: link.link_type,
                label: link.label,
                title: link.title,
                url: link.url,
              }))}
              video_url={content.video_url}
              support_email={content.support_email}
              platform_label={content.platform_label}
              source_label={content.source_label}
              partner_name={content.partner_name}
              technology_labels={content.technology_labels}
              highlightedFields={preview.changed_fields}
            />
          </section>
        </div>

        <ReviewSidePanel
          state={state}
          links={preview.links}
          changedFields={preview.changed_fields}
          notOnPage={fieldsNotOnPage({
            platform_label: content.platform_label,
            source_label: content.source_label,
            // ProductDetail sprint_name prop'u (shared/) Tech Lead onayıyla eklendiğinde
            // `content.sprint_name` verilecek; şimdilik sprint sayfada çizilmiyor.
            sprint_name: null,
            partner_name: content.partner_name,
            technology_labels: content.technology_labels,
            // ProductDetail yalnızca URL'si olan görselleri çizer.
            has_visible_images: hasVisibleImages,
          })}
          hasPartiallyVisibleImages={hasVisibleImages && preview.images.some(({ url }) => !url)}
          checklist={preview.checklist}
        />
      </div>
    </div>
  );
}

/**
 * Karar verilecek başvuru (T-020/T-021). Yalnızca işlem yapılabilir durumda: ilk başvuruda ürünün,
 * bekleyen revizyonda revizyonun kimliği ve sürüm metni. Revizyon okunamadıysa karar verilmez.
 */
function decisionSubject(preview: ReviewPreviewData): DecisionSubject | null {
  const { state, product, content, revision, has_partner } = preview;
  if (!state.actionable) return null;
  // Onay penceresinde yayımlanacak ad: revizyonda önerilen ad, yoksa yayındaki ad.
  const product_name = content.name || product.name || "";
  if (state.kind === "submission") {
    return {
      kind: "submission",
      id: product.id,
      updated_at: product.updated_at,
      product_name,
      has_partner,
    };
  }
  return revision
    ? {
        kind: "revision",
        id: revision.id,
        updated_at: revision.updated_at,
        product_name,
        has_partner,
      }
    : null;
}
