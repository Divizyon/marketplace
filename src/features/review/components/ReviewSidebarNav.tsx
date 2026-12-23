"use client";

import { useSyncExternalStore } from "react";
import badge from "@/shared/ui/badge.module.css";
import { SidebarNav, type SidebarLink } from "@/shared/ui/SidebarNav";
import {
  read_review_counts,
  read_server_review_counts,
  subscribe_review_counts,
} from "./review_count_store";
import { currentHref, REVIEW_LINKS } from "./review_links";
import styles from "./ReviewSidebarNav.module.css";

/**
 * Program Ekibi'nin kenar çubuğu menüsü (DESIGN.md · Yönetim ekranları): panelin bölümleri. Yalnız `/review` altında ve yetkisi olana çizilir (`SidebarMenu`).
 */
export function ReviewSidebarNav() {
  const counts = useSyncExternalStore(
    subscribe_review_counts,
    read_review_counts,
    read_server_review_counts,
  );
  const links: SidebarLink[] = REVIEW_LINKS.map(({ href, label, key, unit, Icon, ...rest }) => {
    const count = counts[key] ?? 0;
    return {
      href,
      label,
      Icon,
      group: "group" in rest ? rest.group : undefined,
      match: (pathname) => currentHref(pathname) === href,
      badge:
        count > 0 ? (
          <>
            <span className={"waiting" in rest ? badge.count : styles.count} aria-hidden>
              {count}
            </span>{" "}
            <span className="visually_hidden">{`(${count} ${unit})`}</span>
          </>
        ) : undefined,
    };
  });

  return <SidebarNav links={links} />;
}
