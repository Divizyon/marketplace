import { SUBMISSION_NOTICES, type SubmissionNoticeCode } from "../submission-notices";

/** Gönderim ve geri çekme sonrası bilgi (T-014 · AC-1.5.2-03, 05, 06). Saf bileşen. */
export function SubmissionNotice({ notice }: { notice: SubmissionNoticeCode | null }) {
  if (!notice) return null;
  const { tone, text } = SUBMISSION_NOTICES[notice];
  return (
    <p role="status" data-tone={tone} className={tone === "success" ? undefined : "muted"}>
      {text}
    </p>
  );
}
