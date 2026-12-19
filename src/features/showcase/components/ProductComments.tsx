import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate } from "@/shared/format";
import detail from "@/shared/product-detail/ProductDetail.module.css";
import badge from "@/shared/ui/badge.module.css";
import { initialOf, toneOf } from "@/shared/ui/CategoryGlyph";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import tone from "@/shared/ui/tone.module.css";
import { listProductComments, type OwnComment, type PublicComment } from "../comments";
import { CommentForm } from "./CommentForm";
import { DeleteCommentButton } from "./DeleteCommentButton";
import { RemoveCommentButton } from "./RemoveCommentButton";
import styles from "./ProductComments.module.css";

const OWN_NAME = "Sen";

/**
 * Ürün sayfasının "Yorumlar" bölümü (T-154), Ürün ekibi'nin altında. Girişliye form, girişsize
 * giriş bağlantılı bilgi kutusu. Liste sırası: yazanın bekleyen yorumları ("Onay bekliyor", yalnız
 * ona görünür), reddedilenleri ("Yayımlanmadı" + varsa gerekçe, yalnız ona), sonra onaylılar en
 * yeni üstte. Yazan kendi yorumunu her durumda silebilir. Yanıt ve düzenleme yoktur; ad yoksa
 * "Divizyon katılımcısı"; e-posta hiçbir yerde gösterilmez. Yalnız Yayında üründe çizilir.
 * Program Ekibi (`canModerate`) onaylı her yorumda onay pencereli "Kaldır" görür (PO geri bildirimi).
 */
export async function ProductComments({
  productId,
  slug,
  signedIn,
  canModerate = false,
}: {
  productId: string;
  slug: string;
  signedIn: boolean;
  /** Oturumdaki kişi Program Ekibi mi; çağıran `lib/auth` ile belirler. */
  canModerate?: boolean;
}) {
  const result = await listProductComments(productId, signedIn);
  const own = result.ok ? result.data.own : [];
  const ownIds = new Set(own.map((c) => c.id));
  const login = `/login?next=${encodeURIComponent(`/showcase/${slug}`)}`;

  return (
    <section className={detail.section} aria-labelledby="product-comments-title">
      <h2 id="product-comments-title" className={detail.section_title}>
        Yorumlar
      </h2>
      {signedIn ? (
        <CommentForm productId={productId} />
      ) : (
        <Notice tone="info">
          <span>
            Yorum yazmak için{" "}
            <Link href={login} className={styles.login}>
              giriş yap
            </Link>
            .
          </span>
        </Notice>
      )}
      {result.ok ? (
        <CommentList
          pending={own.filter((c) => c.status === "pending")}
          rejected={own.filter((c) => c.status === "rejected")}
          approved={result.data.approved}
          ownIds={ownIds}
          canModerate={canModerate}
        />
      ) : (
        <p className={`${layout.muted} ${layout.small}`}>{result.error}</p>
      )}
    </section>
  );
}

function CommentList({
  pending,
  rejected,
  approved,
  ownIds,
  canModerate,
}: {
  pending: readonly OwnComment[];
  rejected: readonly OwnComment[];
  approved: readonly PublicComment[];
  ownIds: ReadonlySet<string>;
  canModerate: boolean;
}) {
  if (pending.length + rejected.length + approved.length === 0) return null;
  return (
    <ul className={styles.list} aria-label="Yorumlar">
      {pending.map((c) => (
        <CommentItem
          key={c.id}
          id={c.id}
          name={OWN_NAME}
          body={c.body}
          createdAt={c.createdAt}
          status={<span className={`${badge.badge} ${badge.accent}`}>Onay bekliyor</span>}
          note="yalnız sen görüyorsun"
          deletable
        />
      ))}
      {rejected.map((c) => (
        <CommentItem
          key={c.id}
          id={c.id}
          name={OWN_NAME}
          body={c.body}
          createdAt={c.createdAt}
          status={<span className={`${badge.badge} ${badge.danger}`}>Yayımlanmadı</span>}
          reason={c.rejectReason}
          deletable
        />
      ))}
      {approved.map((c) => (
        <CommentItem
          key={c.id}
          id={c.id}
          name={c.authorName}
          body={c.body}
          createdAt={c.createdAt}
          deletable={ownIds.has(c.id)}
          removable={canModerate}
        />
      ))}
    </ul>
  );
}

function CommentItem({
  id,
  name,
  body,
  createdAt,
  status,
  note,
  reason,
  deletable,
  removable,
}: {
  id: string;
  name: string;
  body: string;
  createdAt: string;
  status?: ReactNode;
  note?: string;
  reason?: string | null;
  deletable?: boolean;
  removable?: boolean;
}) {
  return (
    <li className={styles.item} data-comment-id={id}>
      <span className={`${tone.tone} ${styles.avatar}`} data-tone={toneOf(name)} aria-hidden>
        {initialOf(name)}
      </span>
      <div className={styles.content}>
        <div className={styles.head}>
          <strong className={styles.name}>{name}</strong>
          {status}
          <time dateTime={createdAt} className={styles.meta}>
            {formatDate(createdAt)}
          </time>
          {note ? <span className={styles.meta}>{note}</span> : null}
        </div>
        <p className={styles.body}>{body}</p>
        {reason ? <p className={styles.reason}>Gerekçe: {reason}</p> : null}
      </div>
      {deletable ? <DeleteCommentButton commentId={id} /> : null}
      {removable ? <RemoveCommentButton commentId={id} /> : null}
    </li>
  );
}
