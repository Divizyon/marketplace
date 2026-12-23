import type { Metadata } from "next";
import { Suspense } from "react";
import { PROGRAM_PROFILE_PATH } from "@/features/participant-profile/paths";
import {
  parseProgramTab,
  ProgramProfileView,
} from "@/features/participant-profile/program/ProgramProfileView";
import { getProgramProfile } from "@/features/participant-profile/program/queries";
import { isProgramTeam, PROGRAM_TEAM_REQUIRED } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

export const metadata: Metadata = { title: "Profilim" };

type Props = { searchParams: Promise<{ tab?: string | string[] }> };

/** Program Ekibi üyesinin kendi profili; başkasının sayfası bu adresten açılmaz. */
export default function ProgramProfilePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <ProgramProfileContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ProgramProfileContent({ searchParams }: Props) {
  const user = await requireUser(PROGRAM_PROFILE_PATH);
  if (!(await isProgramTeam())) return <ErrorMessage message={PROGRAM_TEAM_REQUIRED} />;
  const [{ tab }, result] = await Promise.all([searchParams, getProgramProfile(user.id)]);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  return <ProgramProfileView profile={result.data} tab={parseProgramTab(tab)} />;
}
