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
 * features/selection/useUnsavedChangesGuard.ts'in kopyası (AC-8.1.1-04): feature'lar arası import yasak,
 * üç kopyanın `shared/`'a taşınması ayrı task.
 *
 * Kaydedilmemiş değişiklikte sayfadan çıkışta kullanıcıyı uyarır:
 * sekme kapatma/yenileme (`beforeunload`), iç bağlantı tıklaması (Next.js App Router'da
 * `routeChangeStart` yok; document'te capture aşamasında yakalanır) ve tarayıcının geri tuşu
 * (koruma girdisi + `popstate`). Kayıt tamamlanınca aynı adresin asıl geçmiş girdisine dönülür.
 *
 * Asıllarından farkı: ekranda birden fazla taslak olabilir (bilgi formu ve küratör notları, T-127).
 * Koruma hepsi için bir kez kurulur ve son değişiklik bitince kalkar; kullanıcı tek uyarı görür.
 */
export function useUnsavedChangesGuard(isDirty: boolean): void {
  useEffect(() => {
    if (!isDirty) {
      const { history, location } = window;
      if (dirty_count === 0 && history.state?.[GUARD_ENTRY] === location.href) history.back();
      return;
    }
    dirty_count += 1;
    if (dirty_count === 1) uninstall = install_guard();
    return () => {
      dirty_count -= 1;
      if (dirty_count > 0) return;
      uninstall?.();
      uninstall = null;
    };
  }, [isDirty]);
}

/** Kaydedilmemiş değişikliği olan bileşen sayısı ve kurulu korumanın kaldırıcısı. */
let dirty_count = 0;
let uninstall: (() => void) | null = null;

function install_guard(): () => void {
  const { history, location } = window;
  const href = location.href;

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
}
