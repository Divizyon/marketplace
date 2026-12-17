"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/Button";
import form from "@/shared/ui/form.module.css";
import { Notice } from "@/shared/ui/Notice";
import { TextField } from "@/shared/ui/TextField";
import { is_network_error } from "../network";
import { collection_phase, validate_schedule } from "../schedule";
import {
  close_collection,
  delete_collection,
  feature_collection,
  publish_collection,
  unfeature_collection,
  update_collection_schedule,
} from "../status-actions";
import {
  COLLECTION_NETWORK_ERROR,
  COLLECTION_NO_PRODUCTS,
  COLLECTION_NO_RULE_MATCH,
  COLLECTION_RULE_EMPTY,
  COLLECTION_STALE_HELP,
  COLLECTION_STATUS_FAILED,
  type CollectionDetail,
  type CollectionSchedule,
  type CollectionScheduleErrors,
  type CollectionStatusResult,
} from "../types";
import styles from "./CollectionStatusActions.module.css";
import { CollectionStatusDialog } from "./CollectionStatusDialog";
import { useCollectionVersion } from "./CollectionVersion";

type Props = {
  collection: CollectionDetail;
  /** Vitrinde görünen ürün sayısı; 0 ise yayımlanamaz. Son söz veritabanınındır. */
  product_count: number;
  /** Yalnız Akıllı'da: kurala uyan ürün sayısı. 0 ise yayımlanamaz, yayındaysa uyarı çıkar. */
  rule_match_count?: number;
  /** Bugün, `YYYY-MM-DD` (Europe/Istanbul). */
  today: string;
};

type Action = "publish" | "schedule" | "close" | "delete" | "feature" | "unfeature";
/** Öne çıkarma onay istemez: geri alınabilir ve ziyaretçi erişimini değiştirmez. */
type DialogAction = Exclude<Action, "feature" | "unfeature">;

const SUCCESS: Record<Action, string> = {
  publish: "Koleksiyon yayımlandı.",
  schedule: "Yayın tarihleri kaydedildi.",
  close: "Koleksiyon kapatıldı.",
  delete: "Koleksiyon silindi.",
  feature: "Koleksiyon öne çıkarıldı.",
  unfeature: "Koleksiyon artık öne çıkan değil.",
};

const NO_DATES: CollectionSchedule = { starts_on: "", ends_on: "" };

/**
 * Koleksiyonun yayın eylemleri (T-128 · US-8.1.4). Durum istemcide yazılmaz: geçiş sunucuda ekranın
 * ortak sürümüne koşullu yapılır, sayfa sunucudan yeniden çizilir.
 */
export function CollectionStatusActions({
  collection,
  product_count,
  rule_match_count,
  today,
}: Props) {
  const [version, set_version] = useCollectionVersion(collection.updated_at);
  const [dialog, setDialog] = useState<DialogAction | null>(null);
  const [dates, setDates] = useState(NO_DATES);
  const [date_errors, setDateErrors] = useState<CollectionScheduleErrors>({});
  const [result, setResult] = useState<{ action: Action; outcome: CollectionStatusResult }>();
  const [pending, startTransition] = useTransition();
  const failed = result && !result.outcome.ok ? result.outcome : null;

  const { id, title, status, is_featured } = collection;
  const phase = collection_phase(collection, today);
  const can_publish = status !== "published";
  const no_matches = rule_match_count === 0;
  const no_products = product_count === 0 || no_matches;
  const republishing = collection.first_published_at !== null;
  const publish_label = republishing ? "Yeniden yayımla" : "Yayımla";

  function open(action: DialogAction) {
    setDates({
      starts_on: collection.starts_on ?? "",
      // Geçmiş bitiş tarihi yeniden kullanılamaz.
      ends_on: collection.ends_on !== null && collection.ends_on >= today ? collection.ends_on : "",
    });
    setDateErrors({});
    setResult(undefined);
    setDialog(action);
  }

  function call(action: Action): Promise<CollectionStatusResult> {
    switch (action) {
      case "publish":
        return publish_collection(id, version, dates);
      case "schedule":
        return update_collection_schedule(id, version, dates);
      case "close":
        return close_collection(id, version);
      case "delete":
        return delete_collection(id, version);
      case "feature":
        return feature_collection(id, version);
      case "unfeature":
        return unfeature_collection(id, version);
    }
  }

  function run(action: Action) {
    if (action === "publish" || action === "schedule") {
      const validation = validate_schedule(dates, today);
      setDateErrors(validation.ok ? {} : validation.field_errors);
      if (!validation.ok) return;
    }
    startTransition(async () => {
      let outcome: CollectionStatusResult;
      try {
        outcome = await call(action);
      } catch (error) {
        unstable_rethrow(error); // silme sonrası listeye yönlendirme
        outcome = {
          ok: false,
          error: is_network_error(error) ? COLLECTION_NETWORK_ERROR : COLLECTION_STATUS_FAILED,
        };
      }
      if (!outcome.ok && outcome.field_errors) {
        setDateErrors(outcome.field_errors);
        return;
      }
      if (outcome.ok) set_version(outcome.updated_at);
      setResult({ action, outcome });
      setDialog(null);
    });
  }

  const date_fields = (
    <div className={form.pair}>
      <TextField
        id="collection-starts_on"
        name="starts_on"
        type="date"
        label="Başlangıç tarihi (isteğe bağlı)"
        value={dates.starts_on}
        onChange={(event) => setDates({ ...dates, starts_on: event.target.value })}
        error={date_errors.starts_on}
        help="Boşsa hemen açılır. İleri bir günse o gün kendiliğinden açılır."
      />
      <TextField
        id="collection-ends_on"
        name="ends_on"
        type="date"
        label="Bitiş tarihi (isteğe bağlı)"
        min={today}
        value={dates.ends_on}
        onChange={(event) => setDates({ ...dates, ends_on: event.target.value })}
        error={date_errors.ends_on}
        help="Boşsa kapatana kadar açık kalır. Bitiş günü dahildir."
      />
    </div>
  );
  const dialog_props = (action: DialogAction) => ({
    open: dialog === action,
    pending,
    onConfirm: () => run(action),
    onCancel: () => setDialog(null),
  });

  return (
    <section className={styles.actions} aria-label="Koleksiyon durumu">
      {!can_publish && no_matches ? (
        <Notice tone="error" role="status" title={COLLECTION_RULE_EMPTY}>
          <p>
            Koleksiyon yayında kalır ama kuralın getirdiği ürün yok. Kuralı düzenle ya da
            koleksiyonu kapat.
          </p>
        </Notice>
      ) : null}
      <div className={styles.buttons}>
        {can_publish ? (
          <Button
            variant="secondary"
            disabled={no_products || pending}
            aria-describedby={no_products ? "collection-no-products" : undefined}
            onClick={() => open("publish")}
          >
            {publish_label}
          </Button>
        ) : (
          <>
            <Button variant="secondary" disabled={pending} onClick={() => open("schedule")}>
              Tarihleri düzenle
            </Button>
            {is_featured ? (
              <Button variant="secondary" disabled={pending} onClick={() => run("unfeature")}>
                Öne çıkarmayı kaldır
              </Button>
            ) : phase === "live" ? (
              <Button variant="secondary" disabled={pending} onClick={() => run("feature")}>
                Öne çıkar
              </Button>
            ) : null}
            <Button variant="secondary" disabled={pending} onClick={() => open("close")}>
              Kapat
            </Button>
          </>
        )}
        {status === "draft" && !republishing ? (
          <Button variant="secondary" disabled={pending} onClick={() => open("delete")}>
            Taslağı sil
          </Button>
        ) : null}
      </div>

      {can_publish && no_products ? (
        <p id="collection-no-products" className={form.help}>
          {no_matches ? COLLECTION_NO_RULE_MATCH : COLLECTION_NO_PRODUCTS}
        </p>
      ) : null}
      {phase === "live" && !is_featured ? (
        <p className={form.help}>
          Aynı anda tek koleksiyon öne çıkar; bunu öne çıkarırsan öncekinin işareti kalkar.
        </p>
      ) : null}
      {phase === "expired" ? (
        <p className={form.help}>
          Bitiş tarihi geçti, ziyaretçiler koleksiyonu görmüyor. Tarihi uzatabilir ya da koleksiyonu
          kapatabilirsin.
        </p>
      ) : null}

      {result?.outcome.ok ? (
        <Notice tone="success" role="status" title={SUCCESS[result.action]} />
      ) : failed ? (
        <Notice tone="error" title={failed.error}>
          {failed.stale ? (
            <div className={styles.stale}>
              <p>{COLLECTION_STALE_HELP}</p>
              <Button variant="secondary" onClick={() => window.location.reload()}>
                Güncel hali yükle
              </Button>
            </div>
          ) : null}
        </Notice>
      ) : null}

      <CollectionStatusDialog
        {...dialog_props("publish")}
        title={republishing ? "Koleksiyonu yeniden yayımla" : "Koleksiyonu yayımla"}
        confirm_label={publish_label}
      >
        <p>“{title}” yayımlanacak ve herkese açık olacak.</p>
        {republishing ? null : <p>Yayımlanan koleksiyon silinemez; istediğinde kapatabilirsin.</p>}
        {date_fields}
      </CollectionStatusDialog>
      <CollectionStatusDialog
        {...dialog_props("schedule")}
        title="Yayın tarihlerini düzenle"
        confirm_label="Kaydet"
      >
        {is_featured ? (
          <p>Başlangıcı ileri bir güne alırsan “Öne çıkan” işareti de kalkar.</p>
        ) : null}
        {date_fields}
      </CollectionStatusDialog>
      <CollectionStatusDialog
        {...dialog_props("close")}
        title="Koleksiyonu kapat"
        confirm_label="Kapat"
      >
        <p>
          “{title}” kapatılacak ve ziyaretçilere görünmeyecek.
          {is_featured ? " “Öne çıkan” işareti de kalkar." : ""} Daha sonra yeniden
          yayımlayabilirsin.
        </p>
      </CollectionStatusDialog>
      <CollectionStatusDialog {...dialog_props("delete")} title="Taslağı sil" confirm_label="Sil">
        <p>“{title}” kalıcı olarak silinecek. Bu işlem geri alınamaz; ürünler silinmez.</p>
      </CollectionStatusDialog>
    </section>
  );
}
