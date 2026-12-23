import {
  PRODUCT_TEXT_LIMITS,
  SLUG_FORMAT_ERROR,
  SLUG_LIMITS,
  SLUG_PATTERN,
  charLength,
} from "@/shared/product-rules/fields";
import { requiresPlatform } from "@/shared/units/units";
import type { PastProductChecklistItem, PastProductChecklistResult } from "./types";

type PublishablePastProduct = {
  name: string | null;
  summary: string | null;
  description: string | null;
  category: string | null;
  platform: string | null;
  source: string | null;
  slug: string | null;
  sprint_id: number | null;
  period_id: string | null;
  team_id: string | null;
};

/**
 * Geçmiş dönem ürünü yayımlama kontrol listesi (T-086 · US-6.1.1, AC-6.1.1-02).
 * Zorunlu alanlar: ad, özet, açıklama (300 karakter alt sınırı YOK), kategori, platform,
 * kaynak (sprint_case ise sprint), sayfa adresi (slug), dönem ve ekip.
 * Platform yalnız kategorinin birimi Yazılım ise listede ve zorunludur (T-157); `unit` verilmezse
 * ya da bilinmiyorsa Yazılım sayılır.
 */
export function evaluatePastProductPublishChecklist(
  product: PublishablePastProduct,
  unit?: string | null,
): PastProductChecklistResult {
  const name = product.name?.trim() ?? "";
  const summary = product.summary?.trim() ?? "";
  const description = product.description?.trim() ?? "";
  const slug = product.slug?.trim() ?? "";

  const items: PastProductChecklistItem[] = [
    {
      field: "name",
      label: "Ad",
      satisfied:
        charLength(name) >= PRODUCT_TEXT_LIMITS.name.min &&
        charLength(name) <= PRODUCT_TEXT_LIMITS.name.max,
      reason: !name
        ? "Zorunlu"
        : charLength(name) < PRODUCT_TEXT_LIMITS.name.min
          ? `En az ${PRODUCT_TEXT_LIMITS.name.min} karakter`
          : undefined,
    },
    {
      field: "summary",
      label: "Özet",
      satisfied:
        charLength(summary) >= PRODUCT_TEXT_LIMITS.summary.min &&
        charLength(summary) <= PRODUCT_TEXT_LIMITS.summary.max,
      reason: !summary
        ? "Zorunlu"
        : charLength(summary) < PRODUCT_TEXT_LIMITS.summary.min
          ? `En az ${PRODUCT_TEXT_LIMITS.summary.min} karakter`
          : undefined,
    },
    {
      field: "description",
      label: "Açıklama",
      satisfied:
        description.length > 0 && charLength(description) <= PRODUCT_TEXT_LIMITS.description.max,
      reason: !description ? "Zorunlu (300 karakter alt sınırı yok)" : undefined,
    },
    {
      field: "category",
      label: "Kategori",
      satisfied: Boolean(product.category),
      reason: !product.category ? "Zorunlu" : undefined,
    },
    {
      field: "source",
      label: "Kaynak",
      satisfied: Boolean(product.source),
      reason: !product.source ? "Zorunlu" : undefined,
    },
    {
      field: "slug",
      label: "Sayfa adresi",
      satisfied:
        charLength(slug) >= SLUG_LIMITS.min &&
        charLength(slug) <= SLUG_LIMITS.max &&
        SLUG_PATTERN.test(slug),
      reason: !slug
        ? "Zorunlu"
        : !SLUG_PATTERN.test(slug)
          ? SLUG_FORMAT_ERROR
          : charLength(slug) < SLUG_LIMITS.min
            ? `En az ${SLUG_LIMITS.min} karakter`
            : undefined,
    },
    {
      field: "period_id",
      label: "Dönem",
      satisfied: Boolean(product.period_id),
      reason: !product.period_id ? "Zorunlu" : undefined,
    },
    {
      field: "team_id",
      label: "Ekip",
      satisfied: Boolean(product.team_id),
      reason: !product.team_id ? "Zorunlu" : undefined,
    },
  ];

  if (requiresPlatform(unit)) {
    // Ekrandaki sıra: kategoriden hemen sonra.
    items.splice(items.findIndex((item) => item.field === "category") + 1, 0, {
      field: "platform",
      label: "Platform",
      satisfied: Boolean(product.platform),
      reason: !product.platform ? "Zorunlu" : undefined,
    });
  }

  if (product.source === "sprint_case") {
    items.push({
      field: "sprint_id",
      label: "Sprint",
      satisfied: product.sprint_id !== null,
      reason: product.sprint_id === null ? "Sprint case kaynağında zorunlu" : undefined,
    });
  }

  const missing = items.filter((item) => !item.satisfied);
  return {
    ready: missing.length === 0,
    items,
    missing,
  };
}
