/**
 * İncelemeye gönderim kontrol listesinin forma özel parçaları (T-013, T-014): gönderim sonucu,
 * gizli sürüm alanları ve formdan liste alanlarının okunması. Değerlendirme çekirdeği (kurallar,
 * maddeler, mesajlar) `shared/product-rules/submission-checklist.ts`'tedir (T-058; önizleme ve
 * inceleme de kullanır); buradan da dışa açılır, importlar değişmez.
 */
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
  IMAGES_ANCHOR,
  isSubmittable,
  missingRoleMessage,
  PARTNER_SOURCE,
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
      const raw = formData.get(field);
      return [field, typeof raw === "string" ? raw : null];
    }),
  ) as Record<ChecklistField, string | null>;
}
