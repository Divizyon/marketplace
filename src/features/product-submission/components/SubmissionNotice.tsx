import { Notice } from "@/shared/ui/Notice";
import { SUBMISSION_NOTICES, type SubmissionNoticeCode } from "../submission-notices";

/** Gönderim ve geri çekme sonrası bilgi (T-014 · AC-1.5.2-03, 05, 06). Saf bileşen. */
export function SubmissionNotice({ notice }: { notice: SubmissionNoticeCode | null }) {
  if (!notice) return null;
  const { tone, text } = SUBMISSION_NOTICES[notice];
  // DESIGN.md'de uyarı türü yok: "warning" bilgi kutusu olarak gösterilir.
  return (
    <Notice
      role="status"
      data-tone={tone}
      tone={tone === "success" ? "success" : "info"}
      title={text}
    />
  );
}
