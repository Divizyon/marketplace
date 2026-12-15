/** Koleksiyon yönetim adresleri. İstemci bileşenleri de kullanır; sunucuya özel kod içermez. */
export const COLLECTIONS_PATH = "/review/collections";
export const NEW_COLLECTION_PATH = `${COLLECTIONS_PATH}/new`;
export const COLLECTION_PATH = (id: string) => `${COLLECTIONS_PATH}/${id}`;

/** Oluşturmadan sonra düzenleme ekranında aynı başlık uyarısı (`?same_title=1` · AC-8.1.1-04). */
export const SAME_TITLE_PARAM = "same_title";
