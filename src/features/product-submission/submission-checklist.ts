/**
 * İncelemeye gönderim kontrol listesinin forma özel parçaları (T-013, T-014): gönderim sonucu,
 * gizli sürüm alanları ve formdan liste alanlarının okunması. Değerlendirme çekirdeği (kurallar,
 * maddeler, mesajlar) `shared/product-rules/submission-checklist.ts`'tedir (T-058; önizleme ve
 * inceleme de kullanır); buradan da dışa açılır, importlar değişmez.
 */
import type { ProductDraft } from "@/shared/product-rules/fields";
import {
  CHECKLIST_FIELDS,
  type ChecklistField,
  type ChecklistItem,
  type ChecklistLink,
} from "@/shared/product-rules/submission-checklist";

export {
  buildSubmissionChecklist,
  CHECKLIST_FIELDS,
  CHECKLIST_MESSAGES,
  type ChecklistField,
  type ChecklistInput,
  type ChecklistItem,
  type ChecklistLink,
  type ChecklistState,
  type ChecklistTarget,
  type ChecklistVideo,
  IMAGES_ANCHOR,
  isSubmittable,
  linkChecklistLabel,
  missingRoleMessage,
  PARTNER_SOURCE,
  SPRINT_SOURCE,
  TEAM_FOCUS_PARAM,
  type TeamSummary,
} from "@/shared/product-rules/submission-checklist";

/**
 * "İncelemeye Gönder" sonucu (T-014). Gönderim engellenirse eksik ya da hatalı maddeler (`failed`)
 * ve form alanlarının hataları (`fieldErrors`, kırmızı çerçeve · AC-1.5.2-02) döner.
 */
export type SubmitProductState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Partial<Record<ChecklistField, string>>;
  failed?: Pick<ChecklistItem, "id" | "label" | "message">[];
  /**
   * Gönderimde yeniden kontrol edilen bağlantıların güncel sonuçları. Ekrandaki liste bunlarla
   * güncellenir: son kontrolde ulaşılamayan bağlantı "Tamam" kalmaz (Tech Lead bulgusu, 8 Ara).
   */
  links?: ChecklistLink[];
};

/** Gönderim formunun gizli alanları: ürün kimliği ve kayıtlı sürüm (`updated_at`). */
export const SUBMISSION_VERSION_FIELDS = { id: "product_id", updatedAt: "updated_at" } as const;

/** Formdan okunan liste alanları (canlı liste için; değerler kırpılmadan gelir). */
export function readChecklistFields(formData: FormData): Record<ChecklistField, string | null> {
  return Object.fromEntries(
    CHECKLIST_FIELDS.map((field) => {
      if (field === "platforms") {
        const list = formData
          .getAll("platforms")
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0);
        return [field, list.length > 0 ? list.join(",") : null];
      }
      const raw = formData.get(field);
      return [field, typeof raw === "string" ? raw : null];
    }),
  ) as Record<ChecklistField, string | null>;
}

/**
 * Taslak değerlerinden liste alanları. `sprint_id` taslakta sayı, `platforms` dizi; listede metin
 * (formdan okunanla aynı biçim); diğer alanlar olduğu gibi.
 */
export function toChecklistFields(values: ProductDraft): Record<ChecklistField, string | null> {
  return Object.fromEntries(
    CHECKLIST_FIELDS.map((field) => {
      const value = values[field];
      if (Array.isArray(value)) return [field, value.length > 0 ? value.join(",") : null];
      return [field, typeof value === "number" ? String(value) : (value ?? null)];
    }),
  ) as Record<ChecklistField, string | null>;
}

/**
 * Formda alan adıyla aynı id'yi taşımayan alanlar: maddeye tıklanınca kaydırılacak elemanın id'si
 * (AC-1.5.1-03). Sprint select'i `id="sprint"`, `name="sprint_id"` (T-001 · #115).
 */
const CHECKLIST_ELEMENT_IDS: Partial<Record<ChecklistField, string>> = { sprint_id: "sprint" };

export function checklistElementId(field: ChecklistField): string {
  return CHECKLIST_ELEMENT_IDS[field] ?? field;
}
