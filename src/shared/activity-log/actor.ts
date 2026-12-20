export const UNKNOWN_ACTOR_LABEL = "Bilinmeyen kullanıcı";

/**
 * İşlem geçmişi ve silinen taslaklarda kişi adını biçimlendirir.
 * Maskeli kayıtlarda RPC'nin döndürdüğü `actor_name` olduğu gibi korunur ("Program Ekibi"
 * sabit yazılmaz); `actor_name` null, boş veya yalnızca boşluksa "Bilinmeyen kullanıcı" döner.
 */
export function formatActorName(
  actor_name: string | null | undefined,
  actor_is_masked = false,
): string {
  const trimmed = typeof actor_name === "string" ? actor_name.trim() : "";
  if (actor_is_masked) {
    return trimmed.length > 0 ? trimmed : UNKNOWN_ACTOR_LABEL;
  }
  return trimmed.length > 0 ? trimmed : UNKNOWN_ACTOR_LABEL;
}
