import { PERIOD_NAME_MAX } from "@/shared/periods/types";
import { TextField } from "@/shared/ui/TextField";
import form from "@/shared/ui/form.module.css";
import type { PeriodFormState, PeriodFormValues } from "../types";

/** Dönem formunun alanları: ekleme ve düzenleme aynı alanları kullanır. */
export function PeriodFields({
  id_prefix,
  state,
  initial,
}: {
  /** Aynı sayfada birden fazla form olduğu için alan kimlikleri ön ekle ayrılır. */
  id_prefix: string;
  state: PeriodFormState;
  initial?: PeriodFormValues;
}) {
  const values = state.values ?? initial;
  const errors = state.fieldErrors ?? {};
  return (
    <>
      <TextField
        id={`${id_prefix}-name`}
        name="name"
        label="Dönem adı"
        required
        maxLength={PERIOD_NAME_MAX}
        autoComplete="off"
        defaultValue={values?.name}
        error={errors.name}
        help="Örnek: 2025 ya da 2025 Bahar. Büyük/küçük harf farkıyla aynı ad kullanılamaz."
      />
      <div className={form.pair}>
        <TextField
          id={`${id_prefix}-starts_on`}
          name="starts_on"
          type="date"
          label="Başlangıç tarihi"
          required
          defaultValue={values?.starts_on}
          error={errors.starts_on}
        />
        <TextField
          id={`${id_prefix}-ends_on`}
          name="ends_on"
          type="date"
          label="Bitiş tarihi"
          required
          defaultValue={values?.ends_on}
          error={errors.ends_on}
          help="Başlangıç ve bitiş günü döneme dahildir."
        />
      </div>
    </>
  );
}
