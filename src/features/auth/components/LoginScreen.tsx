import { BackLink } from "./BackLink";
import { LoginChrome } from "./LoginChrome";
import { LoginForm } from "./LoginForm";
import { LoginMascot } from "./LoginMascot";
import styles from "./LoginScreen.module.css";

/**
 * Tam ekran giriş sayfası: kullanıcı siteden ayrı bir yere girdiğini hemen anlar (T-162, Emine'nin
 * kararı). Renkler sitenin açık/koyu temasını izler. Kenar çubuğu ve sekme çubuğu bu sayfada gizlenir (`LoginChrome`).
 */
export function LoginScreen({ next, children }: { next: string; children?: React.ReactNode }) {
  return (
    <div className={styles.screen} data-login-screen>
      <LoginChrome />
      <div className={styles.brand}>
        {children}
        <div className={styles.mark}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/marketplace-light.svg"
            alt="Marketplace"
            width={240}
            height={38}
            className={styles.mark_light}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/marketplace-dark.svg"
            alt=""
            width={240}
            height={38}
            className={styles.mark_dark}
          />
        </div>
        <div className={styles.pitch}>
          <h2>Hesabınla gir, ürünlerini yönet.</h2>
          <p>Ürünlerini kaydet, incelemeye gönder, yayın durumunu takip et.</p>
        </div>
        <LoginMascot />
        <BackLink className={styles.back}>← Geri dön</BackLink>
      </div>
      <div className={styles.side}>
        <div className={styles.panel}>
          <h1>Giriş yap</h1>
          <p className={styles.lead}>Ekibinizin ürünlerini yönetmek için hesabınızla girin.</p>
          <LoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
