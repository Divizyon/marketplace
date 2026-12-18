"use client";

import {
  Bookmark,
  ChartNoAxesColumn,
  Eye,
  Heart,
  History,
  LibraryBig,
  RefreshCw,
  Shapes,
  Sparkles,
  Store,
  ThumbsUp,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import styles from "./SidebarNav.module.css";

const under = (base: string) => (p: string) => p === base || p.startsWith(`${base}/`);
/** Top liste satırı: /top?chart=…; liste seçilmemişse Yeni çıkanlar sayılır. */
const chart = (key: string) => (p: string, q: URLSearchParams) =>
  p === "/top" && (q.get("chart") ?? "yeni") === key;

const LINKS = [
  { href: "/", label: "Vitrin", Icon: Store, match: (p: string) => p === "/" },
  { href: "/categories", label: "Kategoriler", Icon: Shapes, match: under("/categories") },
  { href: "/collections", label: "Koleksiyonlar", Icon: LibraryBig, match: under("/collections") },
  { href: "/stats", label: "İstatistikler", Icon: ChartNoAxesColumn, match: under("/stats") },
  {
    href: "/top?chart=yeni",
    label: "Yeni çıkanlar",
    Icon: Sparkles,
    match: chart("yeni"),
    // Bu satırdan itibaren satırlar "Listeler" başlığı altında durur.
    group: true,
  },
  { href: "/top?chart=bakilan", label: "En çok bakılanlar", Icon: Eye, match: chart("bakilan") },
  {
    href: "/top?chart=begenilen",
    label: "En çok beğenilenler",
    Icon: ThumbsUp,
    match: chart("begenilen"),
  },
  {
    href: "/top?chart=secilen",
    label: "Koleksiyonların gözdesi",
    Icon: Heart,
    match: chart("secilen"),
  },
  {
    href: "/top?chart=guncel",
    label: "Son güncellenenler",
    Icon: RefreshCw,
    match: chart("guncel"),
  },
  // Kişinin bu tarayıcıdaki listeleri (personal-store); yalnız girişte görünür (T-153).
  {
    href: "/saved",
    label: "Kaydettiklerin",
    Icon: Bookmark,
    match: under("/saved"),
    personal: true,
  },
  {
    href: "/recent",
    label: "Son baktıkların",
    Icon: History,
    match: under("/recent"),
    personal: true,
  },
] satisfies {
  href: string;
  label: string;
  Icon: typeof Store;
  match: (p: string, q: URLSearchParams) => boolean;
  group?: boolean;
  personal?: boolean;
}[];

type NavLink = (typeof LINKS)[number];

/** Oturum açık mı; kişisel liste satırları yalnız o zaman görünür. Oturumu çağıran (sunucu) okur. */
export type SidebarNavProps = { signedIn?: boolean };

/** Görünen satırlar. Satır sayısı değişse de "Listeler" başlığı `group` satırına bağlı kalır. */
function visibleLinks({ signedIn = false }: SidebarNavProps): NavLink[] {
  return LINKS.filter((link) => !("personal" in link) || signedIn);
}

function GroupTitle({ link }: { link: NavLink }) {
  return "group" in link && link.group ? (
    <li key="lists" className={styles.group} aria-hidden>
      Listeler
    </li>
  ) : null;
}

/**
 * Menü tekerleği (DESIGN.md · Kenar çubuğu menüsü): üzerine gelinen satıra uzaklık d →
 * [sağa kayma, uzaklaşan dikey itme, ölçek], satır yüksekliği (H) cinsinden.
 */
const WHEEL = [
  [0.3, 0, 1],
  [0.1, 0.025, 1.008],
  [0.05, 0.01, 1],
] as const;
/** Zemin soldan sıkışır: sağ kenar en fazla bu kadar kayar (bölücüye çarpmaz). */
const RIGHT_EDGE = 0.05;
/** Bundan fazla kayan satırın boş kalan yerinde nokta belirir. */
const DOT_AT = 0.2;

export type WheelOffset = { dx: number; dy: number; scale: number; squeeze: number; dot: boolean };

/** Satırın tekerlek konumu; seçili satırın üzerindeyken ya da menü dışında herkes yerinde. */
export function wheelOffset(
  index: number,
  hovered: number,
  selected: number,
  H: number,
  W: number,
): WheelOffset {
  const d = Math.abs(index - hovered);
  if (hovered < 0 || hovered === selected || d >= WHEEL.length) {
    return { dx: 0, dy: 0, scale: 1, squeeze: 1, dot: false };
  }
  const [x, y, scale] = WHEEL[d];
  const dx = x * H;
  const right = Math.min(dx, RIGHT_EDGE * H);
  return {
    dx,
    dy: d === 0 ? 0 : (index < hovered ? -1 : 1) * y * H,
    scale,
    squeeze: W > 0 ? (W - dx + right) / W : 1,
    dot: x > DOT_AT,
  };
}

const vars = (v: Record<string, string | number>) => v as CSSProperties;

function Row({
  href,
  label,
  Icon,
  current,
  hovered,
  offset,
}: NavLink & { current: boolean; hovered: boolean; offset: WheelOffset }) {
  return (
    <Link
      href={href}
      className={styles.link}
      aria-current={current ? "page" : undefined}
      data-hovered={hovered || undefined}
    >
      <span className={styles.dot} data-on={offset.dot || undefined} aria-hidden />
      <span className={styles.x} style={vars({ "--dx": `${offset.dx}px` })}>
        <span className={styles.y} style={vars({ "--dy": `${offset.dy}px`, "--s": offset.scale })}>
          <span className={styles.pill} style={vars({ "--k": offset.squeeze })} aria-hidden />
          <Icon className={styles.link_icon} size={20} strokeWidth={2} aria-hidden />
          <span className={styles.label}>{label}</span>
        </span>
      </span>
    </Link>
  );
}

const REST: WheelOffset = { dx: 0, dy: 0, scale: 1, squeeze: 1, dot: false };

/**
 * Kenar çubuğunun ana bağlantıları. Satırın tıklanan alanı yerinde durur, görünen kısmı kayar
 * (kenarda titreme olmaz). Seçili zemin tek parçadır ve satırdan satıra kayar; içerik anında değişir.
 */
export function SidebarNav(props: SidebarNavProps) {
  const links = visibleLinks(props);
  const pathname = usePathname();
  const params = useSearchParams();
  const filtered = pathname === "/" && params.has("category");
  const selected = links.findIndex(
    ({ href, match }) => match(pathname, params) && !(href === "/" && filtered),
  );
  const [hovered, setHovered] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);
  const [box, setBox] = useState<{ H: number; W: number; tops: number[] } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const rows = [...list.querySelectorAll<HTMLLIElement>(":scope > li:not([aria-hidden])")];
      if (rows.length === 0) return;
      setBox({
        H: rows[0].offsetHeight,
        W: rows[0].offsetWidth,
        tops: rows.map((r) => r.offsetTop),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  const H = box?.H ?? 40;
  const W = box?.W ?? 0;
  const offsets = links.map((_, i) => wheelOffset(i, hovered, selected, H, W));
  const enter = (index: number) => (event: PointerEvent) => {
    if (event.pointerType === "mouse") setHovered(index);
  };

  return (
    <ul ref={listRef} className={styles.list} onPointerLeave={() => setHovered(-1)}>
      {selected >= 0 && box ? (
        <li className={styles.highlight} aria-hidden>
          <span className={styles.hl_x} style={vars({ "--dx": `${offsets[selected].dx}px` })}>
            <span
              className={styles.hl_y}
              style={vars({
                "--ty": `${box.tops[selected] + offsets[selected].dy}px`,
                "--s": offsets[selected].scale,
                height: `${H}px`,
              })}
            >
              <span className={styles.hl_bg} style={vars({ "--k": offsets[selected].squeeze })} />
            </span>
          </span>
        </li>
      ) : null}
      {links.map((link, i) => [
        <GroupTitle key="lists" link={link} />,
        <li key={link.href} onPointerEnter={enter(i)}>
          <Row
            {...link}
            current={i === selected}
            hovered={i === hovered && i !== selected}
            offset={offsets[i]}
          />
        </li>,
      ])}
    </ul>
  );
}

export function SidebarNavFallback(props: SidebarNavProps) {
  return (
    <ul className={styles.list}>
      {visibleLinks(props).map((link) => [
        <GroupTitle key="lists" link={link} />,
        <li key={link.href}>
          <Row {...link} current={false} hovered={false} offset={REST} />
        </li>,
      ])}
    </ul>
  );
}
