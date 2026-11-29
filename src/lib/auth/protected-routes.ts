/**
 * Giriş gerektiren yolların TEK listesi. Yeni korumalı alan = buraya bir satır.
 * Vitrin (/, /showcase/...) oturum gerektirmez (ADR v8 §2).
 */
export const PROTECTED_PATHS = ["/products", "/review"] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
