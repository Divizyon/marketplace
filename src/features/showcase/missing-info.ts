import "server-only";
import { canViewProgramPanel } from "@/lib/auth/permissions";
import { ok, type Result } from "@/shared/result";
import {
  MISSING_INFO_KINDS,
  MISSING_INFO_SUMMARY_LABELS,
  missingInfoHref,
  type MissingInfoCounts,
  type MissingInfoKind,
} from "@/shared/product-rules/missing-info";
import { countMissingInfo } from "@/shared/product-rules/missing-info.server";

/** Kart satırı: sayı ortak sayaçtan, bağlantı eksik bilgiler sayfasının ilgili filtresine (T-172). */
export type MissingRow = { key: MissingInfoKind; label: string; count: number; href: string };

export function toMissingRows(counts: MissingInfoCounts): MissingRow[] {
  return MISSING_INFO_KINDS.map((key) => ({
    key,
    label: MISSING_INFO_SUMMARY_LABELS[key],
    count: counts[key],
    href: missingInfoHref({ field: key }),
  }));
}

/**
 * "Eksik bilgiler" kartının verisi. Yalnız Program Ekibi görür: yetki sunucuda `lib/auth` ile
 * denetlenir ve yetkisizse hiçbir veri okunmaz (`null`). Oturumsuz ziyaretçi sayfayı görmeye devam
 * eder, bu yüzden yönlendiren `isProgramTeam` değil `canViewProgramPanel` kullanılır. Sayılar
 * /review/missing-info ile aynı ortak fonksiyondan (`countMissingInfo`) gelir.
 */
export async function loadMissingInfo(): Promise<Result<MissingRow[]> | null> {
  if (!(await canViewProgramPanel())) return null;
  const counts = await countMissingInfo();
  return counts.ok ? ok(toMissingRows(counts.data)) : counts;
}
