import ui from "@/shared/ui/layout.module.css";
import { formatDateTime } from "../format";
import type { ResubmissionInfo } from "../types";
import styles from "./ResubmissionNotice.module.css";

type Props = { info: ResubmissionInfo };

/**
 * Saf bileşen (T-026 · AC-2.5.3-01/02): incelemedeki ürünün daha önce yayından kaldırılıp yeniden
 * gönderildiğini, son kaldırma gerekçesini ve önceki geri çevirme gerekçelerini gösterir.
 * Gerekçeler düz metin olarak gösterilir, HTML çalıştırılmaz (AGENTS.md · Mimari ve güvenlik).
 * Karar verenin kimliği gösterilmez.
 *
 * TODO(T-026): Kuyruk (#56) ve önizleme (#66) dev'e girince bu bileşen oralara bağlanır.
 */
export function ResubmissionNotice({ info }: Props) {
  if (!info.is_resubmission) return null;
  const { unpublish, rejections } = info;

  return (
    <section aria-labelledby="resubmission-title" className={ui.box}>
      <h2 id="resubmission-title">Yeniden gönderim</h2>
      <p>Bu ürün daha önce yayından kaldırıldı ve ürün ekibi tarafından yeniden gönderildi.</p>

      {unpublish ? (
        <div className={ui.stack_tight}>
          <p className={`${ui.muted} ${ui.small}`}>
            Yayından kaldırıldı:{" "}
            <time dateTime={unpublish.unpublished_at}>
              {formatDateTime(unpublish.unpublished_at)}
            </time>
          </p>
          <p className={styles.reason}>{unpublish.reason ?? "Kaldırma gerekçesi kayıtlı değil."}</p>
        </div>
      ) : (
        <p className={ui.muted}>Kaldırma kaydı bulunamadı.</p>
      )}

      {rejections.length > 0 ? (
        <div className={ui.stack_tight}>
          <h3>Önceki geri çevirmeler</h3>
          <ul className={styles.rejections}>
            {rejections.map((rejection, i) => (
              <li key={`${rejection.rejected_at}-${i}`} className={ui.stack_tight}>
                <p className={`${ui.muted} ${ui.small}`}>
                  <time dateTime={rejection.rejected_at}>
                    {formatDateTime(rejection.rejected_at)}
                  </time>
                </p>
                <p className={styles.reason}>{rejection.reason ?? "Gerekçe kayıtlı değil."}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
