import { isMaturityAllowed, MATURITY_LIVE_LOCKED_ERROR } from "../schemas";
import type { MaturityOption } from "../types";

/**
 * Açıklamalı tek seçim (AC-1.4.1-01): seviyeler veritabanı sırasıyla, açıklama yalnızca doluysa.
 * "Yayında" uygun bağlantı yoksa kilitli ve uyarılıdır (AC-1.4.1-02). Seçim isteğe bağlıdır;
 * "Seçimi kaldır" boşaltır (listede dört seviye kalır).
 */
export function MaturityField({
  options,
  value,
  onValueChange,
  hasLiveEligibleLink,
  error,
}: {
  options: MaturityOption[];
  value: string;
  onValueChange: (value: string) => void;
  hasLiveEligibleLink: boolean;
  error?: string;
}) {
  const errorId = "maturity-error";
  return (
    // fieldset'te aria-invalid desteklenmez (ARIA 1.2); hata aria-describedby ile okunur.
    <fieldset
      className="field"
      data-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend>Olgunluk seviyesi (isteğe bağlı)</legend>
      {options.map((o) => {
        const locked = !isMaturityAllowed(o.value, { hasLiveEligibleLink });
        const descriptionId = `maturity-${o.value}-description`;
        const lockedId = `maturity-${o.value}-locked`;
        const describedBy = [o.description ? descriptionId : null, locked ? lockedId : null]
          .filter(Boolean)
          .join(" ");
        return (
          <div key={o.value}>
            <label style={{ display: "flex", gap: "0.5rem" }}>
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
              <p id={descriptionId} className="muted">
                {o.description}
              </p>
            ) : null}
            {locked ? (
              <p id={lockedId} className="muted">
                {MATURITY_LIVE_LOCKED_ERROR}
              </p>
            ) : null}
          </div>
        );
      })}
      {value ? (
        <button type="button" style={{ alignSelf: "flex-start" }} onClick={() => onValueChange("")}>
          Seçimi kaldır
        </button>
      ) : null}
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
