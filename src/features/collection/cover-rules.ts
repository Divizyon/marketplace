import type { CropRule } from "@/shared/images/types";

/**
 * Koleksiyon kapağı (AC-8.1.1-01). Saf modül: form ve sunucu aynı sabitleri kullanır. Dosya boyutu
 * ve türü bütün görsellerle aynıdır (`shared/images/rules.ts`).
 */

/**
 * Kapağın özel bucket'ı (divizyon-veri#276). Dosya yolu `<collection_id>/<uuid>.<uzantı>`; dosya
 * değişmez, yeni kapak yeni ad alır. Ziyaretçi yalnızca yayındaki koleksiyonun kapağını okuyabilir;
 * yükleme ve silme Program Ekibi'ndedir, bir koleksiyonun kullandığı dosya silinemez.
 */
export const COLLECTION_COVER_BUCKET = "marketplace-collection-covers";

/** 16:9, en az 1280×720 (ekip kapağıyla aynı kural). */
export const COLLECTION_COVER_RULE: CropRule = {
  aspect: { width: 16, height: 9 },
  min_size: { width: 1280, height: 720 },
  messages: {
    too_small: "Kapak görseli en az 1280×720 piksel olmalı.",
    aspect: "Kapak için seçilen alan 16:9 oranında olmalı.",
    missing: "Kapak için 16:9 bir alan seç.",
  },
};

/** Oluşturma formunda kapak seçildiğini bildiren alan; action yönlendirmek yerine `created` döner. */
export const WITH_COVER_FIELD = "with_cover";

export const COLLECTION_COVER_FAILED = "Kapak şu an kaydedilemedi. Tekrar dene.";

/** Yükleme yanıtı; başarıda ekranın ortak sürümü (`updated_at`) de döner. */
export type CollectionCoverImage = { path: string; url: string | null };
export type CollectionCoverResponse =
  { ok: true; image: CollectionCoverImage; updated_at: string } | { ok: false; error: string };

/** "Kapağı kaldır" sonucu. */
export type CollectionCoverRemoval =
  { ok: true; updated_at: string } | { ok: false; error: string };
