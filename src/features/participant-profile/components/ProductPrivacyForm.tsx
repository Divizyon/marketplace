"use client";

import { startTransition, useActionState, useOptimistic } from "react";
import { PRODUCT_STATUS_LABELS } from "@/shared/product-status";
import badge from "@/shared/ui/badge.module.css";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import layout from "@/shared/ui/layout.module.css";
import type { MemberProduct, ProductHiddenState, SetProductHiddenAction } from "../types";

/** AC-7.2.2-03 açıklaması; rozet ve "Birlikte çalıştıkları" hesabı veri tarafında hazır (#255). */
export const PRODUCT_PRIVACY_NOTICE =
  "Gizlediğin ürün profilinde listelenmez, rozet sayına ve “Birlikte çalıştıkları” hesabına girmez; " +
  "o ürünün sayfasında adının yerine “Ekip üyesi · rol” yazar. Ürün ekibindeki üyeliğin, yetkilerin " +
  "ve ürünün kendisi değişmez.";

export const NO_PRODUCTS_TEXT =
  "Henüz bir ürün ekibinde değilsin. Bir ürüne eklendiğinde burada görünür.";

const INITIAL_STATE: ProductHiddenState = {};

function displayName(product: MemberProduct): string {
  return product.name?.trim() || "Adsız taslak";
}

/**
 * Ürün bazında "Bu üründe adım görünmesin" (T-110 · AC-7.2.2-02..04). Listede üyesi olunan,
 * silinmemiş bütün ürünler durumlarıyla yer alır. Seçim anında kaydedilir; kayıt sürerken iyimser
 * değer gösterilir, hata olursa sunucudaki değere döner.
 */
export function ProductPrivacyForm({
  products,
  action,
}: {
  products: MemberProduct[];
  action: SetProductHiddenAction;
}) {
  const [state, submit, pending] = useActionState(action, INITIAL_STATE);
  const [hidden, setOptimistic] = useOptimistic(
    new Map(products.map((p) => [p.product_id, p.hidden])),
    (prev: Map<string, boolean>, next: { product_id: string; hidden: boolean }) =>
      new Map(prev).set(next.product_id, next.hidden),
  );

  function save(product_id: string, next: boolean) {
    const form_data = new FormData();
    form_data.set("product_id", product_id);
    form_data.set("hidden", String(next));
    startTransition(() => {
      setOptimistic({ product_id, hidden: next });
      submit(form_data);
    });
  }

  const saved =
    state.success && !pending && state.product_id
      ? products.find((p) => p.product_id === state.product_id)
      : undefined;

  return (
    <div className={layout.stack}>
      <p className={layout.muted}>{PRODUCT_PRIVACY_NOTICE}</p>
      {products.length === 0 ? (
        <p className={layout.muted}>{NO_PRODUCTS_TEXT}</p>
      ) : (
        <ul className={`${layout.plain_list} ${layout.stack}`}>
          {products.map((product) => {
            const name = displayName(product);
            return (
              <li key={product.product_id} className={layout.stack_tight}>
                <div className={layout.row}>
                  <span>{name}</span>
                  <span className={badge.badge}>{PRODUCT_STATUS_LABELS[product.status]}</span>
                </div>
                <label className={form.check}>
                  <input
                    type="checkbox"
                    name="hidden"
                    checked={hidden.get(product.product_id) ?? false}
                    disabled={pending}
                    onChange={(event) => save(product.product_id, event.target.checked)}
                  />
                  Bu üründe adım görünmesin <span className="visually_hidden">({name})</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <p role="status" className={form.help}>
        {saved
          ? state.hidden
            ? `Kaydedildi: ${displayName(saved)} ürününde adın gizli.`
            : `Kaydedildi: ${displayName(saved)} ürününde adın gizli değil.`
          : null}
      </p>
      {state.error ? <ErrorMessage message={state.error} /> : null}
    </div>
  );
}
