/** `localStorage` anahtarı; anahtarın olmaması sistem teması demektir (DESIGN.md · Tema). */
export const THEME_STORAGE_KEY = "marketplace_theme";

/**
 * Boyamadan önce çalışan satır içi betik: seçim yoksa hiçbir şey yapmaz (sistem teması).
 * Kök layout'un `<head>`'ine konur (DESIGN.md · Tema · Kod).
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
