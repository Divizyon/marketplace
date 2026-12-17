import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TeamIdentityPanel } from "@/features/team-identity/components/TeamIdentityPanel";
import { get_team_identity } from "@/features/team-identity/queries";
import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import layout from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Ekip sayfasını düzenle" };

type Params = { params: Promise<{ id: string }> };

/** Ekip kimliği düzenleme (T-119 · US-7.3.2). Korumalı sayfa kalıbı: (team)/products/page.tsx. */
export default function TeamIdentityPage({ params }: Params) {
  return (
    <section className={layout.stack_loose}>
      <h1>Ekip sayfasını düzenle</h1>
      <Suspense fallback={<LoadingBlock />}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  await requireUser(`/products/teams/${id}`);
  const team = await get_team_identity(id);
  if (!team.ok) return <ErrorMessage message={team.error} />;
  if (!team.data) notFound();
  return <TeamIdentityPanel team={team.data} />;
}
