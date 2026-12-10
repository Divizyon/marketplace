import { useEffect } from "react";

const MESSAGE =
  "Kaydedilmemiş değişiklikleriniz var. Sayfadan ayrılırsanız kaybolacak. Ayrılmak istiyor musunuz?";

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
 * Kaydedilmemiş değişiklikte (AC-1.1.2-07) sayfadan çıkışta kullanıcıyı uyarır:
 * sekme kapatma/yenileme (`beforeunload`), iç bağlantı tıklaması (Next.js App Router'da
 * `routeChangeStart` yok; document'te capture aşamasında yakalanır) ve tarayıcının geri tuşu
 * (koruma girdisi + `popstate`). `isDirty` false olunca (ör. başarılı kayıt) hiçbiri çalışmaz.
 * shortcut: koruma girdisi geçmişte kalır; kayıttan sonra geri tuşu bir kez boşa basar. Rahatsız ederse geri alma eklenir.
 */
export function useUnsavedChangesGuard(isDirty: boolean): void {
  useEffect(() => {
    if (!isDirty) return;

    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !leavesPage(event)) return;
      if (window.confirm(MESSAGE)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onPopState = () => {
      if (window.confirm(MESSAGE)) {
        window.removeEventListener("popstate", onPopState);
        window.history.back();
      } else {
        window.history.pushState(null, "", window.location.href);
      }
    };

    window.history.pushState(null, "", window.location.href);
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
