import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/features/auth/components/LoginScreen";
import { Login_background } from "@/features/auth/components/login_background";
import { load_login_products } from "@/features/showcase/components/login_products";
import { safeRedirectPath } from "@/features/auth/schemas";

export const metadata: Metadata = { title: "Giriş" };

type Props = { searchParams: Promise<{ next?: string | string[] }> };

export default function LoginPage({ searchParams }: Props) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ searchParams }: Props) {
  const { next } = await searchParams;
  return (
    // Adres verilmediyse boş gider: nereye düşüleceğini girişte rol belirler (`signIn`).
    <LoginScreen next={next === undefined ? "" : safeRedirectPath(next)}>
      <Suspense fallback={null}>
        <Background />
      </Suspense>
    </LoginScreen>
  );
}

async function Background() {
  const products = await load_login_products();
  return products.length ? <Login_background products={products} /> : null;
}
