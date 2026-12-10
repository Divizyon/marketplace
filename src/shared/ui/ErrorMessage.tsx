import { Notice } from "./Notice";

/** Hata bildirimi: hata türü uyarı kutusu, `role="alert"` (DESIGN.md · Uyarı ve bildirim kutusu). */
export function ErrorMessage({ message }: { message: string }) {
  return <Notice tone="error" title={message} />;
}
