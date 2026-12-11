import { connection } from "next/server";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";
import table from "@/shared/ui/table.module.css";
import { get_transfer_status, type TransferStatus as TransferStatusData } from "../monitor-queries";

/** Zamanlar UTC saklanır, Europe/Istanbul gösterilir (AGENTS.md · İsimlendirme). */
const date_time = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

const STATUS_LABELS: Record<number, string> = {
  400: "Geçersiz parametre",
  401: "Anahtar geçersiz",
  404: "Ürün bulunamadı",
  429: "İstek sınırı aşıldı",
  500: "Sunucu hatası",
};

export function status_label(status: number): string {
  return STATUS_LABELS[status] ?? (status >= 500 ? "Sunucu hatası" : "İstek hatası");
}

/** Program İzleme aktarım durumu (T-082 · AC-5.1.4): son başarılı aktarım ve son hatalar. */
export async function TransferStatus() {
  await connection();
  const result = await get_transfer_status();
  if (!result.ok) return <ErrorMessage message={result.error} />;
  return <TransferStatusView status={result.data} />;
}

export function TransferStatusView({
  status: { last_success_at, errors },
}: {
  status: TransferStatusData;
}) {
  return (
    <div className={ui.stack_loose}>
      <section className={ui.stack} aria-labelledby="last-success">
        <h2 id="last-success">Son başarılı aktarım</h2>
        {last_success_at ? (
          <p>
            <time dateTime={last_success_at}>{date_time.format(new Date(last_success_at))}</time>
          </p>
        ) : (
          <p className={ui.muted}>Henüz başarılı aktarım yok.</p>
        )}
      </section>
      <section className={ui.stack} aria-labelledby="recent-errors">
        <h2 id="recent-errors">Son hatalar</h2>
        {errors.length === 0 ? (
          <p className={ui.muted}>Kayıtlı hata yok.</p>
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <caption>Son {errors.length} hata, yeniden eskiye</caption>
              <thead>
                <tr>
                  <th scope="col">Zaman</th>
                  <th scope="col">Uç nokta</th>
                  <th scope="col">Durum</th>
                </tr>
              </thead>
              <tbody>
                {errors.map((e, i) => (
                  <tr key={`${e.created_at}-${i}`}>
                    <td>
                      <time dateTime={e.created_at}>
                        {date_time.format(new Date(e.created_at))}
                      </time>
                    </td>
                    <td>
                      <code>{e.endpoint}</code>
                    </td>
                    <td>
                      {e.status} · {status_label(e.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
