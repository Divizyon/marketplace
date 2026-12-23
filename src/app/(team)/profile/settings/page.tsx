import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileVisibilitySection } from "@/features/participant-profile/components/ProfileVisibilitySection";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import layout from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Profil ayarları" };

/**
 * İnce sayfa: başlık ve <Suspense> sınırı (AGENTS.md · Klasör yapısı). Oturum kontrolü ve veri
 * okuma `ProfileVisibilitySection` içindedir (T-110, T-150).
 */
export default function ProfileSettingsPage() {
  return (
    <section className={layout.stack_loose}>
      <div className={layout.stack_tight}>
        <h1>Profil ayarları</h1>
        <p className={layout.muted}>Profilinde nelerin görüneceğini buradan ayarlarsın.</p>
      </div>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <ProfileVisibilitySection />
      </Suspense>
    </section>
  );
}
