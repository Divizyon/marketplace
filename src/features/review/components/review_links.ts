import {
  CalendarDays,
  CircleAlert,
  History,
  Inbox,
  LibraryBig,
  ListChecks,
  MessageSquare,
  PackageCheck,
  Users,
} from "lucide-react";

/**
 * Panelin bölümleri: masaüstünde kenar çubuğu (`ReviewSidebarNav`), mobilde üst şerit (`ReviewNav`)
 * aynı listeyi çizer. `group` satırın üstündeki başlıktır; `waiting` iş bekleyen sayıyı vurgular.
 */
export const REVIEW_LINKS = [
  {
    href: "/review",
    label: "İnceleme kuyruğu",
    key: "queue",
    unit: "başvuru bekliyor",
    Icon: Inbox,
    group: "İnceleme",
    waiting: true,
  },
  {
    href: "/review/comments",
    label: "Yorumlar",
    key: "comments",
    unit: "yorum onay bekliyor",
    Icon: MessageSquare,
    waiting: true,
  },
  {
    href: "/review/missing-info",
    label: "Eksik bilgiler",
    key: "missing",
    unit: "ürün",
    Icon: CircleAlert,
  },
  {
    href: "/review/published",
    label: "Yayındaki ürünler",
    key: "published",
    unit: "ürün",
    Icon: PackageCheck,
    group: "Ürünler",
  },
  {
    href: "/review/past-products",
    label: "Geçmiş ürünler",
    key: "past",
    unit: "ürün",
    Icon: History,
  },
  {
    href: "/review/selections",
    label: "Seçkiler",
    key: "selections",
    unit: "seçki",
    Icon: ListChecks,
    group: "Vitrin",
  },
  {
    href: "/review/collections",
    label: "Koleksiyonlar",
    key: "collections",
    unit: "koleksiyon",
    Icon: LibraryBig,
  },
  {
    href: "/review/periods",
    label: "Dönemler",
    key: "periods",
    unit: "dönem",
    Icon: CalendarDays,
    group: "Program",
  },
  { href: "/review/teams", label: "Ekipler", key: "teams", unit: "ekip", Icon: Users },
] as const;

export type ReviewCountKey = (typeof REVIEW_LINKS)[number]["key"];

export function isReviewPath(pathname: string) {
  return pathname === "/review" || pathname.startsWith("/review/");
}

/** En uzun eşleşen bölüm seçilidir; `/review/<id>` önizlemesi kuyruğun altındadır. */
export function currentHref(pathname: string) {
  const match = REVIEW_LINKS.find(
    ({ href }) => href !== "/review" && (pathname === href || pathname.startsWith(`${href}/`)),
  );
  return match?.href ?? "/review";
}
