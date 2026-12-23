import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate } from "@/shared/format";
import { MemberAvatar, MemberPreview } from "@/shared/participant-profile/MemberPreview";
import { MATURITY_LABELS, type Maturity } from "@/shared/product-status";
import type { RevisionField } from "@/shared/revision/revision-fields";
import { CopySupportEmail } from "./CopySupportEmail";
import { Gallery } from "./Gallery";
import badge from "@/shared/ui/badge.module.css";
import { buttonClass } from "@/shared/ui/Button";
import { toVideoEmbedUrl } from "./video-embed";
import { ArrowUpRight } from "lucide-react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { CategoryGlyph } from "@/shared/ui/CategoryGlyph";
import { ReadMore } from "./ReadMore";
import styles from "./ProductDetail.module.css";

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
 * dönmez (ADR v8 §2). Adı olmayan üye "Ekip üyesi" olarak gösterilir. Vitrinde kimlik yalnız profili
 * açık üyede gelir (`public_product_members.profile_user_id`); `user_id` bu yüzden isteğe bağlıdır.
 *
 * `profile_href` verilirse ad, katılımcının herkese açık profiline giden bağlantı olur
 * (AC-3.2.1-03, AC-7.1.4-01) ve satırda önizleme kartı açılır (AC-7.1.4-02, `MemberPreview`). Yalnız
 * profili açık, hesabı etkin ve adı görünen üyede verilir; çağıran karar verir (vitrinde görünüm).
 * `photo_url` imzalı profil fotoğrafıdır, yoksa robot ya da baş harfler; `headline` önizleme kartındaki başlıktır.
 */
export type ProductDetailMember = {
  user_id?: string;
  name: string | null;
  project_role_label: string | null;
  profile_href?: string;
  photo_url?: string | null;
  headline?: string | null;
};

/**
 * Vurgulanabilen alanlar: revizyon ad kümesi (`images` ve `links` dahil) ve ekip.
 * `platform`, `source`, `sprint_id`, `partner_id` ve `technologies` yalnızca etiketleri verilince
 * çizilir.
 */
export type ProductDetailHighlightField = RevisionField | "members";

export type ProductDetailProps = {
  product: ProductDetailData;
  descriptionContent?: ReactNode;
  images?: readonly ProductDetailImage[];
  links?: readonly ProductDetailLink[];
  members?: readonly ProductDetailMember[];
  video_url?: string | null;
  support_email?: string | null;
  /** Platformların görünen adları (`platforms.label`, sözlük sırasıyla); çağıran sözlükten çözer. */
  platform_labels?: readonly string[];
  /** Geçiş uyumu için tekil platform etiketi; `platform_labels` verilmediyse kullanılır. */
  platform_label?: string | null;
  /**
   * Kaynağın görünen adı (`sources.label`); çağıran sözlükten çözer. İnceleme önizlemesi verir
   * (AC-2.2.1-03); verilmezse satır çizilmez.
   */
  source_label?: string | null;
  /**
   * Sprintin görünen adı (`shared/sprints` · `withSprintLabels`); çağıran yalnız kaynak
   * `sprint_case` ise verir, verilmezse satır çizilmez (AC-2.2.1-03).
   */
  sprint_name?: string | null;
  /**
   * Ürünün dönemi (US-6.3.3): ürün adının altında "Dönem: <ad>" olarak çizilir (AC-6.3.3-01).
   * `href` verilirse ad o dönemle filtreleyen bağlantıdır (AC-6.3.3-02). Dönemsiz üründe verilmez,
   * satır hiç çizilmez.
   */
  period?: { name: string; href?: string } | null;
  /**
   * Ürünü geliştiren ekip (squad, `products.team_id`): "Geliştiren ekip" bölümünün başında çizilir (yorumların hemen üstünde),
   * `href` verilirse ad ekip sayfasına bağlantıdır. Verilmezse yalnız üyeler çizilir.
   */
  team?: { name: string; href?: string } | null;
  /** Partnerin görünen adı (`partners.name`); partner yoksa verilmez. */
  partner_name?: string | null;
  /**
   * Teknoloji etiketlerinin görünen adları (`technologies.label`), gösterilecek sırayla; çağıran
   * sözlükten çözer. Verilmezse ya da boşsa bölüm çizilmez.
   */
  technology_labels?: readonly string[];
  highlightedFields?: readonly ProductDetailHighlightField[];
  /**
   * Başlık bloğunun altındaki eylem butonlarının yanına eklenen öğeler (ör. vitrinde "Bağlantıyı
   * kopyala"). Verilmezse yalnızca ürün bağlantıları çizilir.
   */
  actions?: ReactNode;
  /** Ürün ikonu için kapak adresi (vitrin kartındaki ikonla aynı görünür). */
  icon_url?: string | null;
  /**
   * Başın üstünde tam genişlik çizilen kapak (T-147): ikonla aynı görseldir, 3:1 gösterilir.
   * Verilmezse ya da boşsa banner hiç çizilmez, yer tutucu bırakılmaz.
   */
  cover_url?: string | null;
  /** İkonun listedeki ikondan dönüşmesi için ortak geçiş adı (`icon-<slug>`). */
  icon_transition_name?: string;
  /** Ad altındaki satır (ör. "Geliştiren ekip"). */
  byline?: ReactNode;
  /**
   * Beğeni sayısı (T-152): bilgi şeridinde Güncelleme'den önce "Beğeni / N / kişi beğendi" hücresi.
   * Verilmezse (inceleme önizlemesi, sayı okunamadı) hücre çizilmez.
   */
  likes?: number | null;
  /** Ürün ekibi bölümünün altında çizilen bölüm (vitrinde "Yorumlar", T-154). */
  comments?: ReactNode;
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

function ChangedBadge() {
  return <span className={`${badge.badge} ${badge.accent} ${styles.changed}`}>Değişti</span>;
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
      className={[className, isHighlighted ? styles.highlighted : null].filter(Boolean).join(" ")}
      data-field={isHighlighted ? field : undefined}
      data-highlighted={isHighlighted ? "true" : undefined}
    >
      {isHighlighted ? <ChangedBadge /> : null}
      {children}
    </Tag>
  );
}

/**
 * Bilgi kutusundaki tanım satırı (`<dl>` içinde `<div>` + `<dt>` + `<dd>`). Vurguluysa satır
 * `data-field` taşır ve "Değişti" rozeti değerin önüne gelir.
 */
function InfoRow({
  field,
  highlighted,
  label,
  children,
}: {
  field?: ProductDetailHighlightField;
  highlighted: ReadonlySet<ProductDetailHighlightField>;
  label: string;
  children: ReactNode;
}) {
  const isHighlighted = field ? highlighted.has(field) : false;
  return (
    <div
      className={[styles.row, isHighlighted ? styles.highlighted : null].filter(Boolean).join(" ")}
      data-field={isHighlighted ? field : undefined}
      data-highlighted={isHighlighted ? "true" : undefined}
    >
      <dt>{label}</dt>
      <dd>
        {isHighlighted ? <ChangedBadge /> : null}
        {children}
      </dd>
    </div>
  );
}

/** Avatar zemini: kişiye göre %18–46 arasından sabit oran (DESIGN.md · Avatar ve katılımcı). */
function avatarMix(key: string): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `${18 + (hash % 29)}%`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toLocaleUpperCase("tr-TR");
}

export function ProductDetail({
  product,
  descriptionContent,
  images,
  links,
  members,
  video_url,
  support_email,
  platform_labels,
  platform_label,
  source_label,
  sprint_name,
  period,
  team,
  partner_name,
  technology_labels,
  highlightedFields,
  actions,
  icon_url,
  cover_url,
  icon_transition_name,
  byline,
  likes,
  comments,
}: ProductDetailProps) {
  const highlighted = new Set(highlightedFields ?? []);
  const visibleImages =
    images?.flatMap((image) => (image.url ? [{ id: image.id, url: image.url }] : [])) ?? [];
  const safeLinks = links?.filter((link) => isHttpsUrl(link.url)) ?? [];
  // Oynatıcı adresi doğrulanmış YouTube/Loom/Vimeo kimliğinden üretilir; uymayan video çizilmez (AC-3.2.1-02/04).
  const videoEmbedUrl = toVideoEmbedUrl(video_url);
  const supportEmail = support_email?.trim() || null;
  const hasActions = safeLinks.length > 0 || Boolean(actions);
  const platformText =
    platform_labels && platform_labels.length > 0 ? platform_labels.join(" · ") : platform_label;
  const updated = formatDate(product.updatedAt);

  return (
    <article className={styles.detail}>
      {cover_url ? (
        // Kapak süsleyicidir; ürün adı başta zaten yazılı (alt="" bilinçli).
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover_url} alt="" className={styles.cover} />
      ) : null}
      <header className={styles.hero}>
        <AppIcon
          name={product.name}
          coverUrl={icon_url}
          size="xl"
          transitionName={icon_transition_name}
          className={styles.icon}
        />
        <div className={styles.head}>
          {product.isArchived ? (
            <span className={`${badge.badge} ${badge.accent} ${styles.archived}`}>Arşiv</span>
          ) : null}
          <Highlight field="name" highlighted={highlighted}>
            <h1 className={styles.name}>{product.name}</h1>
          </Highlight>
          <Highlight field="summary" highlighted={highlighted}>
            <p className={styles.summary}>{product.summary}</p>
          </Highlight>
          {byline ? <div className={styles.byline}>{byline}</div> : null}
          {period ? (
            <p className={styles.period}>
              Dönem:{" "}
              {period.href ? (
                <Link href={period.href} aria-label={`${period.name} dönemindeki ürünleri listele`}>
                  {period.name}
                </Link>
              ) : (
                period.name
              )}
            </p>
          ) : null}
        </div>
        {hasActions ? (
          <div className={styles.actions}>
            {safeLinks.length > 0 ? (
              <Highlight
                field="links"
                highlighted={highlighted}
                as="section"
                className={styles.links}
              >
                <h2 className="visually_hidden">Bağlantılar</h2>
                <ul className={styles.link_list}>
                  {safeLinks.map((link, index) => {
                    const text = link.label?.trim() || link.title;
                    const description = text === link.title ? null : link.title;
                    return (
                      <li key={link.link_type} className={styles.link_item}>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={description ? `${text} – ${description}` : undefined}
                          className={buttonClass({
                            variant: index === 0 ? "primary" : "secondary",
                          })}
                        >
                          {text}
                          {index === 0 ? <ArrowUpRight size={18} aria-hidden /> : null}
                        </a>
                        {description ? (
                          <small className={styles.link_note} aria-hidden="true">
                            {description}
                          </small>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </Highlight>
            ) : null}
            {actions}
          </div>
        ) : null}
      </header>

      {visibleImages.length > 0 ? (
        <Highlight field="images" highlighted={highlighted} as="section" className={styles.section}>
          <h2 className={styles.section_title}>Görseller</h2>
          <Gallery images={visibleImages} productName={product.name} />
        </Highlight>
      ) : null}

      <Highlight
        field="description"
        highlighted={highlighted}
        as="section"
        className={styles.section}
      >
        <h2 className={styles.section_title}>Hakkında</h2>
        <ReadMore>
          {descriptionContent ?? <div className={styles.plain}>{product.description}</div>}
        </ReadMore>
      </Highlight>

      {videoEmbedUrl ? (
        <Highlight
          field="video_url"
          highlighted={highlighted}
          as="section"
          className={styles.section}
        >
          <h2 className={styles.section_title}>Tanıtım videosu</h2>
          <div className={styles.video}>
            <iframe
              src={videoEmbedUrl}
              title={`${product.name} tanıtım videosu`}
              loading="lazy"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </Highlight>
      ) : null}

      {/* Bilgi şeridi sayfanın aşağısında: önce görseller ve ürünün kendisi (geri bildirim 20); ekip yorumların hemen üstünde. */}
      {/* Bilgi şeridi: küçük etiket, büyük değer (App Store ürün sayfası düzeni). */}
      {/* Özet şerit: aynı bilgiler aşağıdaki "Ürün bilgileri" listesinde; ekran okuyucu iki kez duymasın. */}
      <ul className={styles.facts} aria-hidden="true">
        {product.category ? (
          <li className={styles.fact}>
            <span className={styles.fact_label}>Kategori</span>
            <CategoryGlyph label={product.category} className={styles.fact_glyph} />
            <span className={styles.fact_sub}>{product.category}</span>
          </li>
        ) : null}
        {product.maturity ? (
          <li className={styles.fact}>
            <span className={styles.fact_label}>Olgunluk</span>
            <span className={styles.fact_value}>{MATURITY_LABELS[product.maturity]}</span>
          </li>
        ) : null}
        {platformText ? (
          <li className={styles.fact}>
            <span className={styles.fact_label}>Platform</span>
            <span className={styles.fact_value}>
              {platform_labels && platform_labels.length > 1
                ? platform_labels.length
                : platformText}
            </span>
            {platform_labels && platform_labels.length > 1 ? (
              <span className={styles.fact_sub}>{platformText}</span>
            ) : null}
          </li>
        ) : null}
        {technology_labels && technology_labels.length > 0 ? (
          <li className={styles.fact}>
            <span className={styles.fact_label}>Teknoloji</span>
            <span className={styles.fact_value}>{technology_labels.length}</span>
            <span className={styles.fact_sub}>{technology_labels.slice(0, 2).join(", ")}</span>
          </li>
        ) : null}
        {typeof likes === "number" ? (
          <li className={styles.fact}>
            <span className={styles.fact_label}>Beğeni</span>
            <span className={styles.fact_value}>{likes}</span>
            <span className={styles.fact_sub}>kişi beğendi</span>
          </li>
        ) : null}
        <li className={styles.fact}>
          <span className={styles.fact_label}>Güncelleme</span>
          <span className={styles.fact_value}>{updated.split(" ").slice(0, 2).join(" ")}</span>
          <span className={styles.fact_sub}>{updated.split(" ").slice(2).join(" ")}</span>
        </li>
      </ul>

      {team || (members && members.length > 0) ? (
        <Highlight
          field="members"
          highlighted={highlighted}
          as="section"
          className={`${styles.section} ${styles.team_section}`}
        >
          <h2 className={styles.section_title}>Geliştiren ekip</h2>
          {team ? (
            <p className={styles.team_name}>
              {team.href ? <Link href={team.href}>{team.name}</Link> : team.name}
            </p>
          ) : null}
          {members && members.length > 0 ? (
            <ul className={styles.members}>
              {members.map((member, index) => {
                const name = member.name ?? "Ekip üyesi";
                const member_initials = member.name ? initials(member.name) : "";
                const avatar_mix = avatarMix(member.user_id ?? name);
                // Profil bağlantısı ve fotoğraf yalnız adı görünen üyede: adsız üye "Ekip üyesi" kalır.
                const linked = Boolean(member.name && member.profile_href);
                // Robot da kimliği ele verir: adsız üyede çizilmez (T-197).
                const robot_id = member.name ? member.user_id : undefined;
                const avatar = (
                  <MemberAvatar
                    className={styles.avatar}
                    src={linked ? (member.photo_url ?? null) : null}
                    user_id={robot_id}
                    initials={member_initials}
                    avatar_mix={avatar_mix}
                  />
                );
                const role = member.project_role_label ? (
                  <span className={styles.member_role}>{member.project_role_label}</span>
                ) : null;

                if (linked && member.name && member.profile_href) {
                  return (
                    <li
                      key={member.user_id ?? index}
                      className={`${styles.member} ${styles.member_linked}`}
                    >
                      <MemberPreview
                        className={styles.member_body}
                        href={member.profile_href}
                        name={member.name}
                        headline={member.headline ?? null}
                        photo_url={member.photo_url ?? null}
                        user_id={robot_id}
                        initials={member_initials}
                        avatar_mix={avatar_mix}
                      >
                        {avatar}
                        <span className={styles.member_text}>
                          <Link
                            href={member.profile_href}
                            className={`${styles.member_name} ${styles.member_link}`}
                          >
                            {name}
                          </Link>
                          {role}
                        </span>
                      </MemberPreview>
                    </li>
                  );
                }

                return (
                  <li key={member.user_id ?? index} className={styles.member}>
                    {avatar}
                    <span className={styles.member_text}>
                      <span className={styles.member_name}>{name}</span>
                      {role}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Highlight>
      ) : null}

      {comments}

      <section className={styles.section} aria-labelledby="product-info-title">
        <h2 id="product-info-title" className={styles.section_title}>
          Ürün bilgileri
        </h2>
        <dl className={styles.list}>
          <InfoRow field="category" highlighted={highlighted} label="Kategori">
            {product.category}
          </InfoRow>
          {product.maturity ? (
            <InfoRow highlighted={highlighted} label="Olgunluk">
              {MATURITY_LABELS[product.maturity]}
            </InfoRow>
          ) : null}
          {platformText ? (
            <InfoRow field="platforms" highlighted={highlighted} label="Platform">
              {platformText}
            </InfoRow>
          ) : null}
          {source_label ? (
            <InfoRow field="source" highlighted={highlighted} label="Kaynak">
              {source_label}
            </InfoRow>
          ) : null}
          {sprint_name ? (
            <InfoRow field="sprint_id" highlighted={highlighted} label="Sprint">
              {sprint_name}
            </InfoRow>
          ) : null}
          {partner_name ? (
            <InfoRow field="partner_id" highlighted={highlighted} label="Partner">
              {partner_name}
            </InfoRow>
          ) : null}
          <InfoRow highlighted={highlighted} label="Son güncelleme">
            {updated}
          </InfoRow>
          {technology_labels && technology_labels.length > 0 ? (
            <InfoRow field="technologies" highlighted={highlighted} label="Teknolojiler">
              <ul aria-label="Teknolojiler" className={`${badge.badges} ${styles.tech}`}>
                {technology_labels.map((label) => (
                  <li key={label} className={badge.badge}>
                    {label}
                  </li>
                ))}
              </ul>
            </InfoRow>
          ) : null}
          {supportEmail ? (
            <div
              className={[
                styles.row,
                styles.row_wide,
                highlighted.has("support_email") ? styles.highlighted : null,
              ]
                .filter(Boolean)
                .join(" ")}
              data-field="support_email"
              data-highlighted={highlighted.has("support_email") ? "true" : undefined}
            >
              <dt>Destek</dt>
              <dd>
                {highlighted.has("support_email") ? <ChangedBadge /> : null}
                <CopySupportEmail email={supportEmail} />
              </dd>
            </div>
          ) : null}
        </dl>
      </section>
    </article>
  );
}
