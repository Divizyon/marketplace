import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "İnceleme kuyruğu" };

/**
 * TODO(review): İnceleme kuyruğu — US-2.1.1
 * TODO(Tech Lead): requireUser yerine requireProgramTeam() (lib/auth/permissions.ts) — AC-2.1.1-01
 */
export default function ReviewQueuePage() {
  return (
    <section className="stack">
      <h1>İnceleme kuyruğu</h1>
      <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  await requireUser("/review");
  return <p className="muted">İnceleme ve yayın özelliği (Epic 2) burada geliştirilecek.</p>;
}
