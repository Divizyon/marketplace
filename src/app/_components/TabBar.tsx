"use client";

import {
  CircleUserRound,
  LibraryBig,
  Shapes,
  Store,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { Sheet } from "@/shared/ui/Sheet";
import { isShelfList } from "@/shared/ui/SidebarNav";
import styles from "./TabBar.module.css";

type SheetKey = "account";

function Indicator() {
  return (
    <motion.span
      layoutId="tabbar-current"
      className={styles.indicator}
      transition={{ type: "spring", bounce: 0.25, duration: 0.4 }}
      aria-hidden
    />
  );
}

function TabContent({
  Icon,
  icon,
  label,
  current,
}: {
  Icon: LucideIcon;
  /** Ikonun yerine çizilecek düğüm (Hesap sekmesinde baş harf avatarı). */
  icon?: ReactNode;
  label: string;
  current: boolean;
}) {
  return (
    <>
      {current ? <Indicator /> : null}
      {icon ? (
        <span className={styles.icon}>{icon}</span>
      ) : (
        <Icon size={22} strokeWidth={current ? 2.4 : 1.8} aria-hidden className={styles.icon} />
      )}
      <span className={styles.label}>{label}</span>
    </>
  );
}

const under = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

/**
 * Mobil sekme çubuğu (DESIGN.md · Sekme çubuğu): Vitrin, Kategoriler, Trendler, Koleksiyonlar, Hesap.
 * İlk dördü sayfa bağlantısıdır; Hesap alttan açılan sayfadır, içeriği sunucuda çizilip verilir.
 * `accountIcon` verilirse Hesap ikonunun yerine çizilir (girişte baş harf avatarı).
 */
export function TabBar({ account, accountIcon }: { account: ReactNode; accountIcon?: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const location = `${pathname}?${params}`;
  const shelfList = isShelfList(pathname, params);
  // Sayfa açıldığı adresle birlikte tutulur: adres değişince (sayfadaki bir bağlantıya dokunuldu)
  // açık sayfa kendiliğinden kapanmış sayılır.
  const [opened, setOpened] = useState<{ key: SheetKey; at: string } | null>(null);
  const sheet = opened && opened.at === location ? opened.key : null;
  const setSheet = useCallback(
    (key: SheetKey | null) => setOpened(key ? { key, at: location } : null),
    [location],
  );
  const close = useCallback(() => setOpened(null), []);

  const tabs = [
    { href: "/", label: "Vitrin", Icon: Store, current: pathname === "/" || shelfList },
    {
      href: "/categories",
      label: "Kategoriler",
      Icon: Shapes,
      current: under(pathname, "/categories"),
    },
    {
      href: "/top",
      label: "Trendler",
      Icon: TrendingUp,
      current: under(pathname, "/top") && !shelfList,
    },
    {
      href: "/collections",
      label: "Koleksiyonlar",
      Icon: LibraryBig,
      current: under(pathname, "/collections"),
    },
  ];

  return (
    <>
      <nav aria-label="Sekmeler" className={styles.bar}>
        <LayoutGroup id="tabbar">
          {tabs.map(({ href, label, Icon, current }) => (
            <Link
              key={href}
              href={href}
              className={styles.tab}
              aria-current={current ? "page" : undefined}
            >
              <TabContent Icon={Icon} label={label} current={current && sheet === null} />
            </Link>
          ))}
          <button
            type="button"
            className={styles.tab}
            aria-expanded={sheet === "account"}
            onClick={() => setSheet("account")}
          >
            <TabContent
              Icon={CircleUserRound}
              icon={accountIcon}
              label="Hesap"
              current={sheet === "account"}
            />
          </button>
        </LayoutGroup>
      </nav>
      <Sheet open={sheet === "account"} onClose={close} title="Hesap">
        {account}
      </Sheet>
    </>
  );
}
