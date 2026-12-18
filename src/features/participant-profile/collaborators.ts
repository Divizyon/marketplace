/**
 * "Birlikte çalıştıkları" (T-113 · AC-7.1.3-03..04). Veri `marketplace.public_profile_collaborators`
 * görünümündendir (divizyon-veri #255, #282). Görünüm her okumada hesaplanır; kapalı ve pasif
 * profilleri, gizlenen ürünleri süzer, en fazla 8 kişiyi ortak ürün sayısı ve Türkçe ad sırasıyla
 * `position`'a (1–8) yazar, `show_collaborators` kapalıysa boş döner. Bu süzgeçler ve sınır
 * uygulamada tekrar yazılmaz. Saf modül.
 */

/** `public_profile_collaborators` satırı (görünüm kolonları tiplerde `null` olabilir). */
export type CollaboratorRow = {
  collaborator_id: string | null;
  name: string | null;
  surname: string | null;
  /** `avatars` bucket'ındaki dosya adı; kişinin `show_photo`'su kapalıysa `null`. */
  avatar_url: string | null;
  shared_product_count: number | null;
  position: number | null;
};

export type Collaborator = {
  user_id: string;
  name: string;
  surname: string;
  /** İmzalı fotoğraf adresi; fotoğraf yoksa ya da imzalanamadıysa `null` (baş harfler). */
  photo_url: string | null;
  shared_product_count: number;
};

/**
 * Görünümün `position` sırasıyla kişi listesi. Kimliği ya da adı eksik satır atlanır; fotoğraf
 * imzalı adresiyle eşlenir.
 */
export function buildCollaborators(
  rows: readonly CollaboratorRow[],
  photos: ReadonlyMap<string, string | null>,
): Collaborator[] {
  return rows
    .flatMap((row) => {
      const name = row.name?.trim() ?? "";
      const surname = row.surname?.trim() ?? "";
      if (!row.collaborator_id || !(name || surname)) return [];
      return [
        {
          position: row.position ?? Number.MAX_SAFE_INTEGER,
          person: {
            user_id: row.collaborator_id,
            name,
            surname,
            photo_url: row.avatar_url ? (photos.get(row.avatar_url) ?? null) : null,
            shared_product_count: Math.max(row.shared_product_count ?? 0, 0),
          },
        },
      ];
    })
    .sort((a, b) => a.position - b.position)
    .map((e) => e.person);
}

/** "3 ortak ürün". */
export function sharedProductsText(count: number): string {
  return `${count} ortak ürün`;
}
