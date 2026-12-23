/**
 * Koleksiyonun alanı (T-137): Program Ekibi seçer. Vitrinin üst satırındaki sağ kart alanı seçilmiş
 * yayındaki koleksiyonları bu sırayla döndürür. `null`: alan yoktur, koleksiyon o kartta gösterilmez.
 * Kolondaki liste veritabanında da denetlenir.
 */
export const COLLECTION_AREAS = ["yazilim", "yeni_medya", "animasyon"] as const;
export type CollectionArea = (typeof COLLECTION_AREAS)[number];

export const COLLECTION_AREA_LABELS: Record<CollectionArea | "", string> = {
  "": "Yok",
  yazilim: "Yazılım",
  yeni_medya: "Yeni Medya",
  animasyon: "Animasyon",
};

/** Listede olmayan kayıt, alan seçilmemiş sayılır. */
export function read_collection_area(value: string | null | undefined): CollectionArea | null {
  return COLLECTION_AREAS.find((area) => area === value) ?? null;
}
