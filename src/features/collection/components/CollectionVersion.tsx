"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type Version = [version: string, set_version: (updated_at: string) => void];

const VersionContext = createContext<Version | null>(null);

/**
 * Düzenleme ekranının ortak sürümü (`updated_at`, T-128). Ekrandaki her koşullu yazma bu sürümü
 * gönderir ve başarıda dönen yeni sürümü buraya yazar; böylece yayımladıktan sonra form yanlışlıkla
 * "bu sırada değişti" demez. Yazma koşullu olduğundan başarı, arada başka kayıt olmadığını gösterir.
 */
export function CollectionVersionProvider({
  updated_at,
  children,
}: {
  updated_at: string;
  children: ReactNode;
}) {
  return <VersionContext value={useState(updated_at)}>{children}</VersionContext>;
}

/** Ekranın sürümü; sağlayıcı yoksa (oluşturma formu) bileşenin kendi sürümü. */
export function useCollectionVersion(initial: string): Version {
  const local = useState(initial);
  return useContext(VersionContext) ?? local;
}
