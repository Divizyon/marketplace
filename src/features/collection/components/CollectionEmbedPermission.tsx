"use client";

import { useState, useTransition } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import { set_collection_embed } from "../actions";
import { is_network_error } from "../network";
import { COLLECTION_EMBED_FAILED, COLLECTION_NETWORK_ERROR } from "../types";

type Props = {
  collection_id: string;
  initial_allow_embed: boolean;
  /** Testte değiştirilir. */
  reload?: () => void;
};

/**
 * Gömme izni (T-131 · US-8.2.3); varsayılan kapalı. Yazım koleksiyonun sürümünü (`updated_at`)
 * ilerletir. Bilgi formu eski sürümle kalıp "bu sırada değişti" hatası almasın diye sayfa
 * yenilenir; formda kaydedilmemiş değişiklik varsa formun kendi çıkış uyarısı gösterilir.
 */
export function CollectionEmbedPermission({
  collection_id,
  initial_allow_embed,
  reload = () => window.location.reload(),
}: Props) {
  const [allowed, setAllowed] = useState(initial_allow_embed);
  const [error, setError] = useState<string | null>(null);
  const [pending, startSave] = useTransition();

  function save(next: boolean) {
    setError(null);
    startSave(async () => {
      try {
        const result = await set_collection_embed(collection_id, next);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setAllowed(result.allow_embed);
        reload();
      } catch (cause) {
        setError(is_network_error(cause) ? COLLECTION_NETWORK_ERROR : COLLECTION_EMBED_FAILED);
      }
    });
  }

  return (
    <section className={ui.stack} aria-labelledby="collection-embed-title">
      <h2 id="collection-embed-title">Gömme</h2>
      {error ? <ErrorMessage message={error} /> : null}
      <div className={form.field}>
        <label className={form.check}>
          <input
            type="checkbox"
            checked={allowed}
            disabled={pending}
            onChange={(event) => save(event.target.checked)}
            aria-describedby="collection-embed-help"
          />
          Başka sitelere gömülmesine izin ver
        </label>
        <p id="collection-embed-help" className={form.help}>
          Açıkken koleksiyon sayfasında gömme kodu gösterilir. Kapatırsan gömüldüğü sitelerde
          ürünler yerine bilgilendirme görünür.
        </p>
      </div>
    </section>
  );
}
