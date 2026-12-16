import type { PeriodOption } from "@/shared/periods/types";
import { TextField } from "@/shared/ui/TextField";
import form from "@/shared/ui/form.module.css";
import { WarningIcon } from "@/shared/ui/icons";
import { TEAM_NAME_MAX_LENGTH } from "../schemas";
import type { TeamFormState, TeamFormValues } from "../types";

/**
 * Ekip adı, Aktif/Pasif durumu ve dönem çoklu seçimi alanları (T-089 · US-6.2.2).
 * Yeni ekip formu ve düzenleme penceresinde ortak kullanılır.
 */
export function TeamFields({
  id_prefix,
  periods,
  state,
  initial,
}: {
  id_prefix: string;
  periods: PeriodOption[];
  state: TeamFormState;
  initial?: TeamFormValues;
}) {
  const values = state.values ?? initial ?? { name: "", is_active: false, period_ids: [] };
  const selected_periods = new Set(values.period_ids);
  const status_id = `${id_prefix}-status`;
  const periods_error_id = `${id_prefix}-periods-error`;

  return (
    <>
      <TextField
        id={`${id_prefix}-name`}
        name="name"
        label="Ekip adı"
        required
        maxLength={TEAM_NAME_MAX_LENGTH}
        defaultValue={values.name}
        error={state.fieldErrors?.name}
        help="Büyük/küçük harf ve Türkçe karakter farkı (ş/s, ğ/g, ü/u, ö/o, ç/c, ı/i) gözetmeden benzersizdir."
      />

      <div className={form.field}>
        <label htmlFor={status_id}>Durum</label>
        <select id={status_id} name="is_active" defaultValue={values.is_active ? "true" : "false"}>
          <option value="true">Aktif</option>
          <option value="false">Pasif</option>
        </select>
        <p className={form.help}>
          Pasif ekipler yalnızca Program Ekibi tarafından geçmiş dönem ürünlerinde seçilebilir.
        </p>
      </div>

      <fieldset
        className={form.field}
        aria-describedby={state.fieldErrors?.period_ids ? periods_error_id : undefined}
      >
        <legend>Programda bulunduğu dönemler</legend>
        {periods.length === 0 ? (
          <p className={form.help}>Henüz tanımlı dönem yok.</p>
        ) : (
          <div className={form.options}>
            {periods.map((period) => (
              <label key={period.id} className={form.check}>
                <input
                  type="checkbox"
                  name="period_ids"
                  value={period.id}
                  defaultChecked={selected_periods.has(period.id)}
                />
                <span>{period.name}</span>
              </label>
            ))}
          </div>
        )}
        {state.fieldErrors?.period_ids ? (
          <p id={periods_error_id} className={form.error}>
            <WarningIcon size={16} />
            <span>{state.fieldErrors.period_ids}</span>
          </p>
        ) : (
          <p className={form.help}>Birden fazla dönem seçilebilir.</p>
        )}
      </fieldset>
    </>
  );
}
