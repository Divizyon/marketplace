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

/** Üst çubuğun sağındaki "Ürün ekle" bağlantısı (oturum açmış kişi). */
export function AddProductButton() {
  return (
    <Link href="/products/new" className={buttonClass({ variant: "primary" })}>
      <Plus size={18} strokeWidth={2.5} aria-hidden />
      Ürün ekle
    </Link>
  );
}
