import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/features/auth/components/LoginScreen";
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
  return <LoginScreen next={safeRedirectPath(next)} />;
}
