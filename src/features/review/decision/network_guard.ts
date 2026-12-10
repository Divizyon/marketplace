import { unstable_rethrow } from "next/navigation";
import { DECISION_MESSAGES, type DecisionState } from "./types";

/**
 * Ağ hatası mı? product-submission/useDraftAutosave'deki `isNetworkError`'ın kopyası: bir feature
 * başka bir feature'dan import edemez (AGENTS.md · Klasör yapısı). İki kopyanın shared'a taşınması
 * ayrı bir iştir.
 */
export function is_network_error(error: unknown) {
  return (
    !navigator.onLine ||
    (error instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(error.message))
  );
}

/**
 * Karar action'ını istemcide güvenle çağırır (TS-F2.3-006 · AC-2.3.1-03), taslak ve revizyon
 * kaydındaki yöntemle: çevrimdışıysa istek gönderilmez; ağ hatası `network_error`, beklenmeyen hata
 * genel mesaj olarak döner, hata sayfası açılmaz. Sunucunun `redirect`/`notFound`'u istemcide bu
 * promise'i reddeder; `unstable_rethrow` onları Next'e bırakır.
 */
export async function call_decision(
  call: () => Promise<DecisionState>,
  network_error: string,
): Promise<DecisionState> {
  if (!navigator.onLine) return { error: network_error };
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error);
    return {
      error: is_network_error(error) ? network_error : DECISION_MESSAGES.unexpected,
    };
  }
}
