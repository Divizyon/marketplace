"use client";

import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { buttonClass } from "@/shared/ui/Button";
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
      {collapsed ? (
        <PanelLeftOpen size={20} strokeWidth={2} aria-hidden />
      ) : (
        <PanelLeftClose size={20} strokeWidth={2} aria-hidden />
      )}
    </button>
  );
}

/** Daraltılmış halde yalnız "+" ikonu ve ipucu gösteren "Ürün ekle" bağlantısı. */
export function AddProductButton() {
  const collapsed = useSidebarCollapsed();

  return (
    <Link
      href="/products/new"
      aria-label={collapsed ? "Ürün ekle" : undefined}
      title={collapsed ? "Ürün ekle" : undefined}
      className={buttonClass({ variant: "primary", full: true, className: styles.add_link })}
    >
      <Plus size={18} strokeWidth={2.5} aria-hidden />
      <span className={styles.add_label} hidden={collapsed}>
        Ürün ekle
      </span>
    </Link>
  );
}
