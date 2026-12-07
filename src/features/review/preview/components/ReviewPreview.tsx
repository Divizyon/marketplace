import { formatDate } from "@/shared/format";
import { PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import type { ReviewPreviewData } from "../types";
import { ReviewActions } from "./ReviewActions";
import { ReviewSidePanel } from "./ReviewSidePanel";

/**
 * İnceleme önizlemesi (US-2.2.1). Saf bileşen: veri çekmez, yetki bilmez (yetki queries.ts'te).
 * Bu dalda yalnızca önizlemeye özel yerleşim var: üst bar, yan panel ve ana alanda yer tutucu.
 * Vitrin kartı ve ürün sayfası ortak bileşenleri bekliyor (README · Bekleyen önkoşul).
 */
export function ReviewPreview({ preview }: { preview: ReviewPreviewData }) {
  const { product, state, revision } = preview;

  return (
    <div className="stack">
      <header className="stack">
        <h1>İnceleme önizlemesi{product.name ? `: ${product.name}` : null}</h1>
        <p className="muted">
          {state.kind === "revision" ? "Yayındaki ürünün güncellemesi" : "İlk yayın başvurusu"} ·{" "}
          {PRODUCT_STATUS_LABELS[product.status]}
          {revision?.submitted_at ? ` · Gönderim ${formatDate(revision.submitted_at)}` : null}
        </p>
        <ReviewActions actionable={state.actionable} notice={state.notice} />
      </header>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "2rem", alignItems: "flex-start" }}>
        <section
          aria-labelledby="preview-main-heading"
          className="stack"
          style={{ flex: "3 1 32rem", minWidth: 0 }}
        >
          <h2 id="preview-main-heading">Ziyaretçinin göreceği sayfa</h2>
          {/* TODO(önkoşul task — shared): ProductCard ortak görünümü + ProductDetail'e galeri,
              bağlantı, ekip, video ve destek e-postası prop'ları. Veri hazır: preview.images,
              preview.links, preview.members, preview.product.video_url. Kopya yazılmaz. */}
          <p className="card muted">
            Vitrin kartı ve ürün sayfası önizlemesi, ortak ürün bileşenleri hazır olunca burada
            gösterilecek.
          </p>
        </section>

        <div style={{ flex: "1 1 16rem" }}>
          <ReviewSidePanel kind={state.kind} links={preview.links} />
        </div>
      </div>
    </div>
  );
}
