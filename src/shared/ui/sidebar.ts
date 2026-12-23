/** Kenar çubuğu daraltma tercihi çerez adı (T-158). */
export const SIDEBAR_COOKIE = "sidebar_collapsed";

/** Yedek `localStorage` anahtarı. */
export const SIDEBAR_STORAGE_KEY = "marketplace_sidebar_collapsed";

/** Aynı sekmedeki bileşenleri eşitleyen özel olay adı. */
export const SIDEBAR_CHANGE_EVENT = "marketplace:sidebar";

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Boyamadan önce çalışan satır içi betik (`THEME_SCRIPT` kalıbı): çerezde (yoksa localStorage
 * yedeğinde) daraltma tercihi varsa `html[data-sidebar="collapsed"]` koyar; yenilemede flash olmaz.
 */
export const SIDEBAR_SCRIPT = `try{var m=document.cookie.match(/(?:^|; )${SIDEBAR_COOKIE}=([^;]*)/);var v=m?m[1]:localStorage.getItem("${SIDEBAR_STORAGE_KEY}");if(v==="1")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;

export function readSidebarCollapsed(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.sidebar === "collapsed";
}

export function setSidebarCollapsed(collapsed: boolean): void {
  if (typeof document === "undefined") return;
  if (collapsed) {
    document.documentElement.dataset.sidebar = "collapsed";
  } else {
    delete document.documentElement.dataset.sidebar;
  }
  document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "1" : "0"}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
  } catch {
    // Depolama kapalıysa yalnız çerez yeterlidir.
  }
  window.dispatchEvent(new CustomEvent<boolean>(SIDEBAR_CHANGE_EVENT, { detail: collapsed }));
}

export function subscribeSidebarCollapsed(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SIDEBAR_CHANGE_EVENT, listener);
  return () => window.removeEventListener(SIDEBAR_CHANGE_EVENT, listener);
}
