import { normalizeText } from "@/shared/text";
import {
  REVISION_FIELDS,
  revisionFieldKind,
  type RevisionChanges,
  type RevisionField,
  type RevisionValues,
} from "./revision-fields";

export type RevisionDiff = {
  /** Yalnızca değişen anahtarlar, düzenlenmiş (normalleştirilmiş) değerleriyle. */
  changes: RevisionChanges;
  /** Değişen anahtarlar, REVISION_FIELDS sırasıyla. */
  changed_fields: RevisionField[];
};

/** Kaydedilen biçimle aynı kural (features/product-submission/schemas.ts): satır sonu, NFC, kırpma; boş metin null. */
function normalizeNullable(value: string | null): string | null {
  if (value === null) return null;
  const text = normalizeText(value);
  return text.length ? text : null;
}

/** Etiket kodları: normalleştirilmiş, boşlar atılmış, tekrarsız; ilk görülme sırası korunur. */
function normalizeCodes(values: readonly string[]): string[] {
  return [...new Set(values.map(normalizeText).filter(Boolean))];
}

function sameCodes(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a);
  return a.length === b.length && b.every((code) => set.has(code));
}

/**
 * Yayındaki değerlerle düzenlenmiş değerleri karşılaştırır (saf fonksiyon). Metinler kaydedilen
 * biçimde karşılaştırılır: yalnızca boşluk, satır sonu ya da Unicode biçimi farkı değişiklik sayılmaz.
 * Teknoloji etiketleri sırasızdır.
 */
export function diffRevision(published: RevisionValues, edited: RevisionValues): RevisionDiff {
  const changes: Record<string, unknown> = {};
  const changed_fields: RevisionField[] = [];

  for (const field of REVISION_FIELDS) {
    if (revisionFieldKind(field) === "codes") {
      const before = normalizeCodes(published[field] as string[]);
      const after = normalizeCodes(edited[field] as string[]);
      if (sameCodes(before, after)) continue;
      changes[field] = after;
    } else {
      const before = normalizeNullable(published[field] as string | null);
      const after = normalizeNullable(edited[field] as string | null);
      if (before === after) continue;
      changes[field] = after;
    }
    changed_fields.push(field);
  }

  return { changes: changes as RevisionChanges, changed_fields };
}
