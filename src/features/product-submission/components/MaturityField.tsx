import { Button } from "@/shared/ui/Button";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import { isMaturityAllowed, maturityLiveLockedError } from "../schemas";
import type { MaturityOption } from "../types";
import styles from "./MaturityField.module.css";

/**
 * Açıklamalı tek seçim (AC-1.4.1-01): seviyeler veritabanı sırasıyla, açıklama yalnızca doluysa.
 * "Yayında" uygun bağlantı yoksa kilitli ve uyarılıdır (AC-1.4.1-02); Yeni Medya ve Animasyon'da
 * geçerli tanıtım videosu da kilidi açar (T-157). Kilit seçili kategorinin birimine göre anında değişir. Seçim isteğe bağlıdır;
 * "Seçimi kaldır" boşaltır (listede dört seviye kalır).
 */
export function MaturityField({
  options,
  value,
  onValueChange,
  hasLiveEligibleLink,
  hasValidVideo = false,
  unit = null,
  error,
}: {
  options: MaturityOption[];
  value: string;
  onValueChange: (value: string) => void;
  hasLiveEligibleLink: boolean;
  /** Kayıtlı geçerli tanıtım videosu var mı (T-157). */
  hasValidVideo?: boolean;
  /** Seçili kategorinin birimi; verilmezse Yazılım. */
  unit?: string | null;
  error?: string;
}) {
  const errorId = "maturity-error";
  return (
    // fieldset'te aria-invalid desteklenmez (ARIA 1.2); hata aria-describedby ile okunur.
    <fieldset
      className={form.field}
      data-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend>Olgunluk seviyesi (isteğe bağlı)</legend>
      {options.map((o) => {
        const locked = !isMaturityAllowed(o.value, { hasLiveEligibleLink, hasValidVideo, unit });
        const descriptionId = `maturity-${o.value}-description`;
        const lockedId = `maturity-${o.value}-locked`;
        const describedBy = [o.description ? descriptionId : null, locked ? lockedId : null]
          .filter(Boolean)
          .join(" ");
        return (
          <div key={o.value} className={styles.option}>
            <label className={form.check}>
              <input
                type="radio"
                name="maturity"
                value={o.value}
                checked={value === o.value}
                // Kayıtlı "Yayında" seçimi bağlantı kalkınca kilitlenmez: disabled alan gönderilmez ve
                // seçim sessizce silinirdi. Gönderilir, sunucu olgunluk alanına hata döner.
                disabled={locked && value !== o.value}
                aria-describedby={describedBy || undefined}
                onChange={() => onValueChange(o.value)}
              />
              {o.label}
            </label>
            {o.description ? (
              <p id={descriptionId} className={`${form.help} ${styles.indent}`}>
                {o.description}
              </p>
            ) : null}
            {locked ? (
              <p id={lockedId} className={`${form.help} ${styles.indent}`}>
                {maturityLiveLockedError(unit)}
              </p>
            ) : null}
          </div>
        );
      })}
      {value ? (
        <div>
          <Button variant="text" onClick={() => onValueChange("")}>
            Seçimi kaldır
          </Button>
        </div>
      ) : null}
      {error ? (
        <p id={errorId} className={form.error}>
          <WarningIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </fieldset>
  );
}
