import type { Metadata } from "next";
import { Suspense } from "react";
import { TransferStatus } from "@/features/program-api/components/transfer_status";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Program İzleme aktarımı" };

/** Program Ekibi'ne özel (yetki review layout'unda ve sorguda). */
export default function ProgramMonitoringPage() {
  return (
    <section className={ui.stack_loose}>
      <div className={ui.stack_tight}>
        <h1>Program İzleme aktarımı</h1>
        <p className={ui.muted}>
          Program İzleme&apos;nin ürün verisini çektiği API&apos;nin durumu.
        </p>
      </div>
      <Suspense fallback={<LoadingBlock label="Aktarım durumu yükleniyor…" />}>
        <TransferStatus />
      </Suspense>
    </section>
  );
}
