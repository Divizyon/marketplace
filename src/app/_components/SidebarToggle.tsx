"use client";

import { ChevronLeft } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  readSidebarCollapsed,
  setSidebarCollapsed,
  subscribeSidebarCollapsed,
} from "@/shared/ui/sidebar";
import styles from "./AppSidebar.module.css";

function useSidebarCollapsed() {
  return useSyncExternalStore(subscribeSidebarCollapsed, readSidebarCollapsed, () => false);
}

/**
 * Masaüstü kenar çubuğu daralt/genişlet düğmesi (T-158).
 * İlk değeri `html[data-sidebar]` özniteliğinden okur; tıklanınca çerez ve DOM'u günceller.
 */
export function SidebarToggle() {
  const collapsed = useSidebarCollapsed();
  const label = collapsed ? "Kenar çubuğunu genişlet" : "Kenar çubuğunu daralt";

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={label}
      aria-expanded={!collapsed}
      aria-controls="app-sidebar-nav"
      title={label}
      onClick={() => setSidebarCollapsed(!collapsed)}
    >
      <span className={styles.toggleIcon}>
        <ChevronLeft size={20} strokeWidth={2} aria-hidden />
      </span>
    </button>
  );
}
