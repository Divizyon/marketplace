/**
 * Ağ hatası mı? product-submission/useDraftAutosave'deki `isNetworkError`'ın ve
 * review/decision/network_guard'daki `is_network_error`'ın kopyası: bir feature başka bir feature'dan
 * import edemez (AGENTS.md · Klasör yapısı). Kopyaların shared'a taşınması ayrı bir iştir.
 */
export function is_network_error(error: unknown) {
  return (
    !navigator.onLine ||
    (error instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(error.message))
  );
}
