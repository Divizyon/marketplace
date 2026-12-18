import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { safeRedirectPath } from "@/features/auth/schemas";
import { Logo } from "@/shared/ui/Logo";
import styles from "./login.module.css";

export const metadata: Metadata = { title: "Giriş" };

type Props = { searchParams: Promise<{ next?: string | string[] }> };

export default function LoginPage({ searchParams }: Props) {
  return (
    <div className={styles.stage}>
      <section className={styles.card}>
        <div className={styles.head}>
          <Logo aria-hidden className={styles.logo} />
          <h1>Giriş yap</h1>
          <p className={styles.lead}>Ekibinizin ürünlerini yönetmek için hesabınızla girin.</p>
        </div>
        <Suspense>
          <Form searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  );
}

async function Form({ searchParams }: Props) {
  const { next } = await searchParams;
  return <LoginForm next={safeRedirectPath(next)} />;
}
