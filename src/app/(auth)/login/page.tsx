import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { safeRedirectPath } from "@/features/auth/schemas";
import form from "@/shared/ui/form.module.css";

export const metadata: Metadata = { title: "Giriş" };

type Props = { searchParams: Promise<{ next?: string | string[] }> };

export default function LoginPage({ searchParams }: Props) {
  return (
    <section className={form.form}>
      <h1>Giriş yap</h1>
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Form({ searchParams }: Props) {
  const { next } = await searchParams;
  return <LoginForm next={safeRedirectPath(next)} />;
}
