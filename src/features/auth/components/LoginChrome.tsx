"use client";

import { useEffect } from "react";

/**
 * Giriş ekranı açıkken `body[data-login]` koyar; kenar çubuğu ve sekme çubuğu buna göre gizlenir.
 * `:has([data-login-screen])` kullanılmaz: Next önceki sayfayı gizli tutar (geri dönüşte durumu
 * korumak için), gizli sayfanın DOM'u kalır ve vitrin kabuğu da gizli kalırdı. Gizlenen sayfanın
 * efektleri temizlenir, bu yüzden işaret kalkar.
 */
export function LoginChrome() {
  useEffect(() => {
    document.body.dataset.login = "";
    return () => {
      delete document.body.dataset.login;
    };
  }, []);
  return null;
}
