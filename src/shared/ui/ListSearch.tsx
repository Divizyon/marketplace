import Link from "next/link";
import { Button, buttonClass } from "./Button";
import form from "./form.module.css";
import styles from "./ListSearch.module.css";
import { SEARCH_MAX_LENGTH, SEARCH_PARAM } from "./list-search";

type FieldProps = {
  id: string;
  label: string;
  value: string;
  name?: string;
};

/** Yalnız arama alanı: mevcut bir GET formunun içine konur (ör. inceleme kuyruğu filtreleri). */
export function SearchField({ id, label, value, name = SEARCH_PARAM }: FieldProps) {
  return (
    <div className={`${form.field} ${styles.field}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type="search"
        defaultValue={value}
        maxLength={SEARCH_MAX_LENGTH}
        autoComplete="off"
        enterKeyHint="search"
      />
    </div>
  );
}

type Props = FieldProps & {
  /** Formun gideceği yol; sayfa adresi (`/review/published`). */
  action: string;
  /** Aramayla birlikte korunacak diğer adres parametreleri. */
  keep?: Record<string, string | undefined>;
  /** Gönderimden sonra kaydırılacak bölüm kimliği. */
  anchor?: string;
};

/**
 * Bağımsız arama kutusu (GET formu): değer sayfa adresinde `q` olarak durur, sunucuda doğrulanır
 * ve aranır (DESIGN.md · Yönetim ekranları). Doluyken "Temizle" aramayı sıfırlar.
 */
export function ListSearch({ action, keep = {}, anchor, ...field }: Props) {
  const hash = anchor ? `#${anchor}` : "";
  const name = field.name ?? SEARCH_PARAM;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(keep))
    if (value && key !== name) params.set(key, value);
  const clear = `${action}${params.size ? `?${params}` : ""}${hash}`;
  return (
    <form
      key={field.value}
      method="GET"
      action={`${action}${hash}`}
      role="search"
      aria-label={field.label}
      className={styles.search}
    >
      {Object.entries(keep).map(([key, value]) =>
        value && key !== name ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <SearchField {...field} />
      <div className={form.actions}>
        <Button type="submit" variant="secondary">
          Ara
        </Button>
        {field.value ? (
          <Link href={clear} className={buttonClass({ variant: "text" })}>
            Temizle
          </Link>
        ) : null}
      </div>
    </form>
  );
}
