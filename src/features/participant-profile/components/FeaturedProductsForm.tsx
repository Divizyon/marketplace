"use client";

import { useActionState, useId } from "react";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import layout from "@/shared/ui/layout.module.css";
import { FEATURED_FIELDS } from "../schemas";
import type {
  FeaturedProductsData,
  FeaturedProductsState,
  SetFeaturedProductsAction,
} from "../types";

export const FEATURED_HELP =
  "Profilinin başında en fazla 3 ürün gösterebilirsin. Yalnızca Yayında olan ve adını gizlemediğin ürünler seçilebilir.";
export const NO_FEATURED_OPTIONS_TEXT =
  "Öne çıkarabileceğin ürün yok. Ekibinde olduğun bir ürün yayımlandığında burada seçebilirsin.";

const INITIAL_STATE: FeaturedProductsState = {};

/**
 * Öne çıkan ürünler (T-111 · AC-7.1.1-04). Yalnızca profil sahibinin ayarlar ekranında görünür.
 * Üç sıralı seçim alanı; boş bırakılan atlanır. Form betik kapalıyken de gönderilir. Kayıt sürerken
 * buton `aria-disabled` olur, ikinci gönderim engellenir; aynı ürün iki sırada seçilirse sunucu reddeder.
 */
export function FeaturedProductsForm({
  data,
  action,
}: {
  data: FeaturedProductsData;
  action: SetFeaturedProductsAction;
}) {
  const id = useId();
  const [state, submit, pending] = useActionState(action, INITIAL_STATE);

  if (data.options.length === 0) {
    return <p className={layout.muted}>{NO_FEATURED_OPTIONS_TEXT}</p>;
  }

  return (
    <form
      action={submit}
      className={form.form}
      onSubmit={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <p className={layout.muted}>{FEATURED_HELP}</p>
      {FEATURED_FIELDS.map((field, index) => (
        <div key={field} className={form.field}>
          <label htmlFor={`${id}-${field}`}>{`${index + 1}. öne çıkan`}</label>
          <select id={`${id}-${field}`} name={field} defaultValue={data.selected[index] ?? ""}>
            <option value="">Seçilmedi</option>
            {data.options.map((option) => (
              <option key={option.product_id} value={option.product_id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div>
        <Button type="submit" variant="primary" aria-disabled={pending}>
          Kaydet
        </Button>
      </div>
      <p role="status" className={form.help}>
        {pending ? "Kaydediliyor…" : state.success ? "Öne çıkan ürünler kaydedildi." : null}
      </p>
      {state.error && !pending ? <ErrorMessage message={state.error} /> : null}
    </form>
  );
}
