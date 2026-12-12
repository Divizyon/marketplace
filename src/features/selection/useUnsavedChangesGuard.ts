import { useEffect } from "react";

const MESSAGE =
  "Kaydedilmemiş değişikliklerin var. Sayfadan ayrılırsan kaybolacak. Ayrılmak istiyor musun?";
const GUARD_ENTRY = "marketplace_unsaved_changes_guard";

/** Aynı sekmede, başka sayfaya giden iç bağlantı mı? Yeni sekme/pencere, indirme, dış adres ve sayfa içi çapa değil. */
function leavesPage(event: MouseEvent): boolean {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
    return false;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement)) return false;
  if ((anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return false;
  const next = new URL(anchor.href, window.location.href);
  if (next.origin !== window.location.origin) return false;
  return next.pathname + next.search !== window.location.pathname + window.location.search;
}

/**
 * Seçki düzenleme ekranının kopyası (T-066 · AC-4.1.3-02): `features/product-submission/useUnsavedChangesGuard`
 * ile aynı davranış; feature'lar arası import yasak olduğu için burada tutuldu, `shared/`'a taşınması ayrı
 * task. Uyarı metni DESIGN.md · Arayüz metinleri gereği "sen" diliyle yazıldı.
 *
 * Kaydedilmemiş değişiklikte (AC-1.1.2-07) sayfadan çıkışta kullanıcıyı uyarır:
 * sekme kapatma/yenileme (`beforeunload`), iç bağlantı tıklaması (Next.js App Router'da
 * `routeChangeStart` yok; document'te capture aşamasında yakalanır) ve tarayıcının geri tuşu
 * (koruma girdisi + `popstate`). Kayıt tamamlanınca aynı adresin asıl geçmiş girdisine dönülür.
 */
export function useUnsavedChangesGuard(isDirty: boolean): void {
  useEffect(() => {
    const { history, location } = window;
    const href = location.href;
    if (!isDirty) {
      if (history.state?.[GUARD_ENTRY] === href) history.back();
      return;
    }

    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !leavesPage(event)) return;
      if (window.confirm(MESSAGE)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const add_guard_entry = () => history.pushState({ [GUARD_ENTRY]: href }, "", href);
    const onPopState = (event: PopStateEvent) => {
      if (location.href !== href || event.state?.[GUARD_ENTRY] === href) return;
      if (window.confirm(MESSAGE)) {
        window.removeEventListener("beforeunload", warn);
        window.removeEventListener("popstate", onPopState);
        history.back();
      } else {
        add_guard_entry();
      }
    };

    if (history.state?.[GUARD_ENTRY] !== href) add_guard_entry();
    window.addEventListener("beforeunload", warn);
    window.addEventListener("popstate", onPopState);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("click", onClick, true);
    };
  }, [isDirty]);
}
