import type { ImageKind } from "./image-types";

/**
 * Yükleme başlarken yazılan, bitince silinen kayıt (AC-1.6.1-06). Dosya içeriği tutulmaz, yalnızca
 * ad: sayfa yeniden açıldığında kalmış kayıt, yüklemenin yarıda kaldığını ve görselin taslağa
 * eklenmediğini gösterir.
 */
export type PendingUpload = { id: string; kind: ImageKind; file_name: string; started_at: number };

const prefix = (product_id: string) => `marketplace:upload-pending:v1:${product_id}:`;

export function write_pending_upload(product_id: string, entry: PendingUpload) {
  try {
    window.localStorage.setItem(`${prefix(product_id)}${entry.id}`, JSON.stringify(entry));
  } catch {
    // Depolamaya erişilemezse yükleme çalışır, yalnızca yarım kalma bildirimi olmaz.
  }
}

export function remove_pending_upload(product_id: string, id: string) {
  try {
    window.localStorage.removeItem(`${prefix(product_id)}${id}`);
  } catch {
    // Bkz. write_pending_upload.
  }
}

export function read_pending_uploads(product_id: string): PendingUpload[] {
  const found: PendingUpload[] = [];
  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(prefix(product_id))) continue;
      try {
        const entry = JSON.parse(storage.getItem(key) ?? "") as Partial<PendingUpload> | null;
        if (
          (entry?.kind === "cover" || entry?.kind === "gallery" || entry?.kind === "logo") &&
          typeof entry.id === "string" &&
          key === `${prefix(product_id)}${entry.id}` &&
          typeof entry.file_name === "string" &&
          Number.isFinite(entry.started_at)
        )
          found.push(entry as PendingUpload);
      } catch {
        continue;
      }
    }
  } catch {
    return [];
  }
  return found.sort((a, b) => a.started_at - b.started_at);
}
