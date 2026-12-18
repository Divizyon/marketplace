"use client";

import { usePersonalList } from "@/features/showcase/personal-store";
import { SidebarNav } from "@/shared/ui/SidebarNav";

/**
 * Kenar çubuğu bağlantıları + kişisel listelerin görünürlüğü (T-153, PO kararı 18 Ara):
 * girişsizde "Kaydettiklerin" ve "Son baktıkların" yoktur; girişte "Son baktıkların" her zaman,
 * "Kaydettiklerin" yalnız en az bir kayıt varken görünür. Kayıt listesi sunucuda boş olduğu için
 * "Kaydettiklerin" ilk boyamada çizilmez, tarayıcı listeyi okuyunca gelir.
 */
export function SidebarLinks({ signedIn }: { signedIn: boolean }) {
  const saved = usePersonalList("saved");
  return <SidebarNav saved={signedIn && saved.length > 0} recent={signedIn} />;
}
