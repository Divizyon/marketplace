"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { MATURITY_LABELS } from "@/shared/product-status";
import { Button, buttonClass } from "@/shared/ui/Button";
import { Notice, type NoticeTone } from "@/shared/ui/Notice";
import badge from "@/shared/ui/badge.module.css";
import ui from "@/shared/ui/layout.module.css";
import segmented from "@/shared/ui/segmented.module.css";
import table from "@/shared/ui/table.module.css";
import { showMoreLabel } from "@/shared/ui/ShowMore";
import { MISSING_INFO_SUMMARY_LABELS, missingInfoHref } from "@/shared/product-rules/missing-info";
import { MAX_BULK_ASSIGN_PRODUCTS } from "../schemas";
import {
  MATURITY_REQUIRES_PASSIVE_TEAM,
  MISSING_FIELD_KINDS,
  MISSING_FIELD_LABELS,
  SPRINT_CELL_TEXT,
  sprintCellState,
  type FillMissingInfoItemResult,
  type FillMissingInfoSummary,
  type MissingFieldKind,
  type MissingInfoListResult,
  type MissingInfoProductRow,
} from "../types";
import { AssignMissingInfoDialog } from "./AssignMissingInfoDialog";
import styles from "./MissingInfoManager.module.css";

type MissingInfoManagerProps = {
  data: MissingInfoListResult;
  activeField: MissingFieldKind | null;
  /** Adresteki doğrulanmış arama metni; tür bağlantılarında korunur. */
  q?: string;
};

/** İlk görünen satır sayısı; kalanı "Diğer (N)" ile açılır. */
const INITIAL_ROWS = 5;

/** Program Ekibi'nin atayamadığı içerik eksikleri (T-172): yalnız gösterilir, "İncele" ile açılır. */
const CONTENT_GAPS = [
  { key: "missing_category", label: MISSING_INFO_SUMMARY_LABELS.category },
  { key: "missing_cover", label: MISSING_INFO_SUMMARY_LABELS.cover },
  { key: "missing_description", label: MISSING_INFO_SUMMARY_LABELS.description },
] as const satisfies ReadonlyArray<{ key: keyof MissingInfoProductRow; label: string }>;

function ContentCell({ item }: { item: MissingInfoProductRow }) {
  const gaps = CONTENT_GAPS.filter((gap) => item[gap.key]);
  if (gaps.length === 0) return <>—</>;
  return (
    <div className={styles.cell_stack}>
      {gaps.map((gap) => (
        <span key={gap.key} className={`${badge.badge} ${badge.danger}`}>
          {gap.label}
        </span>
      ))}
    </div>
  );
}

type AssignmentReport = {
  tone: NoticeTone;
  title: string;
  details: Array<{
    product_id: string;
    product_name: string;
    message: string;
    result: FillMissingInfoItemResult["result"];
  }>;
};

function buildAssignmentReport(
  summary: FillMissingInfoSummary,
  targetProducts: MissingInfoProductRow[],
): AssignmentReport {
  const nameById = new Map(
    targetProducts.map((product) => [product.id, product.name?.trim() || "İsimsiz ürün"]),
  );

  const nonUpdated = summary.results
    .filter((item) => item.result !== "updated")
    .map((item) => ({
      product_id: item.product_id,
      product_name: nameById.get(item.product_id) ?? "Ürün",
      message: item.message,
      result: item.result,
    }));

  const title =
    summary.updated_count > 0
      ? `${summary.updated_count} ürün güncellendi.`
      : summary.unchanged_count > 0 && summary.skipped_count === 0
        ? "Değişiklik yapılmadı."
        : "Hiçbir ürün güncellenemedi.";

  const tone: NoticeTone =
    summary.updated_count > 0 && nonUpdated.length === 0
      ? "success"
      : summary.updated_count === 0 && summary.skipped_count > 0
        ? "error"
        : "info";

  return { tone, title, details: nonUpdated };
}

/**
 * Sprint hücresi (T-169): durum `sprintCellState` ile belirlenir; "Eksik" yalnız sayaca ve filtreye giren
 * ürünlerde görünür. Sprinti gerekmeyen ürün nedeniyle birlikte yazılır, "—" yalnız etiketi bulunamayan sprinttir.
 */
function SprintCell({ item }: { item: MissingInfoProductRow }) {
  const state = sprintCellState(item);
  if (state === "missing") {
    return <span className={`${badge.badge} ${badge.danger}`}>{SPRINT_CELL_TEXT.missing}</span>;
  }
  if (state === "assigned") return <>{item.sprint_label}</>;
  if (state === "unknown") return <>{SPRINT_CELL_TEXT.unknown}</>;
  return <span className={`${ui.small} ${ui.muted}`}>{SPRINT_CELL_TEXT[state]}</span>;
}

/**
 * Program Ekibi eksik bilgi tamamlama ekranı (T-085, AC-5.2.3-01..05).
 * Tür filtresi (segment kontrolü), toplam sayı, satır seçimi (en fazla 200),
 * tekli/toplu atama ve ürün bazlı sonuç mesajlarını yönetir.
 */
export function MissingInfoManager({ data, activeField, q = "" }: MissingInfoManagerProps) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [report, setReport] = useState<AssignmentReport | null>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [expanded, setExpanded] = useState(false);
  // Toplu seçim yalnız ekranda görünen satırları kapsar: gizli satır seçilemez, "Tümünü seç" onları saymaz.
  const shownItems = useMemo(
    () => (expanded ? data.items : data.items.slice(0, INITIAL_ROWS)),
    [data.items, expanded],
  );
  const hiddenCount = data.items.length - shownItems.length;

  // Yalnız "Ata" ile doldurulabilecek eksiği olan satırlar seçilebilir (T-172).
  const selectableItems = useMemo(() => shownItems.filter((item) => item.can_assign), [shownItems]);
  const visibleIdSet = useMemo(
    () => new Set(selectableItems.map((item) => item.id)),
    [selectableItems],
  );
  const visibleSelectedIds = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet],
  );
  const selectedIdSet = useMemo(() => new Set(visibleSelectedIds), [visibleSelectedIds]);
  const selectedProducts = useMemo(
    () => selectableItems.filter((item) => selectedIdSet.has(item.id)),
    [selectableItems, selectedIdSet],
  );

  const allSelected =
    selectableItems.length > 0 && visibleSelectedIds.length === selectableItems.length;
  const someSelected = visibleSelectedIds.length > 0 && !allSelected;
  const exceedsLimit = visibleSelectedIds.length > MAX_BULK_ASSIGN_PRODUCTS;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  function toggleAll() {
    if (allSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(selectableItems.map((item) => item.id));
  }

  function toggleRow(productId: string) {
    setSelectedIds((current) => {
      const visible = current.filter((id) => visibleIdSet.has(id));
      if (visible.includes(productId)) {
        return visible.filter((id) => id !== productId);
      }
      return [...visible, productId];
    });
  }

  function handleAssignCompleted(
    summary: FillMissingInfoSummary,
    targetProducts: MissingInfoProductRow[],
  ) {
    setReport(buildAssignmentReport(summary, targetProducts));
    setSelectedIds([]);
    router.refresh();
  }

  return (
    <div className={ui.stack}>
      <div className={styles.toolbar}>
        <nav aria-label="Eksik bilgi türü filtresi" className={segmented.segmented}>
          <Link
            href={missingInfoHref({ q })}
            className={`${segmented.option} ${styles.segment_link}`}
            aria-current={activeField === null ? "page" : undefined}
          >
            Tümü ({data.counts.total})
          </Link>
          {MISSING_FIELD_KINDS.map((kind) => (
            <Link
              key={kind}
              href={missingInfoHref({ field: kind, q })}
              className={`${segmented.option} ${styles.segment_link}`}
              aria-current={activeField === kind ? "page" : undefined}
            >
              {MISSING_FIELD_LABELS[kind]} ({data.counts[kind]})
            </Link>
          ))}
        </nav>

        <p className={`${ui.small} ${ui.muted}`}>
          {activeField === null
            ? `Toplam ${data.counts.total} üründe eksik bilgi var.`
            : `Seçili filtrede ${data.filtered_count} / ${data.counts.total} ürün gösteriliyor.`}
        </p>
      </div>

      {report ? (
        <Notice tone={report.tone} title={report.title} role="status">
          {report.details.length > 0 ? (
            <ul className={styles.result_list}>
              {report.details.map((item) => (
                <li key={`${item.product_id}-${item.result}`}>
                  <strong>{item.product_name}</strong>: {item.message}
                </li>
              ))}
            </ul>
          ) : null}
        </Notice>
      ) : null}

      {exceedsLimit ? (
        <Notice
          tone="error"
          title={`Tek seferde en fazla ${MAX_BULK_ASSIGN_PRODUCTS} ürün seçebilirsin. Seçimini azaltıp tekrar dene.`}
        />
      ) : null}

      {data.items.length === 0 ? (
        <div className={ui.stack_tight}>
          <p className={ui.muted}>
            {q
              ? `“${q}” için sonuç bulunamadı.`
              : activeField === null
                ? "Eksik bilgisi olan ürün yok."
                : "Bu türde eksik bilgisi olan ürün yok."}
          </p>
          {activeField !== null || q ? (
            <div>
              <Link href="/review/missing-info" className={buttonClass({ variant: "text" })}>
                {q ? "Aramayı temizle" : "Filtreyi temizle"}
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <div className={styles.bulk_bar}>
            <div className={ui.row}>
              <span className={`${ui.small} ${ui.muted}`}>
                {visibleSelectedIds.length > 0
                  ? `${visibleSelectedIds.length} ürün seçildi`
                  : "Toplu atama için satır seç"}
              </span>
              {hiddenCount > 0 ? (
                <span className={`${ui.small} ${ui.muted}`}>
                  Tümünü seç yalnız görünen {shownItems.length} satırı kapsar; {hiddenCount} satır
                  gizli.
                </span>
              ) : null}
              {visibleSelectedIds.length > 0 ? (
                <Button variant="text" onClick={() => setSelectedIds([])}>
                  Seçimi temizle
                </Button>
              ) : null}
            </div>

            <AssignMissingInfoDialog
              mode="bulk"
              products={selectedProducts}
              teams={data.teams}
              sprints={data.sprints}
              periods={data.periods}
              maturityLevels={data.maturity_levels}
              triggerLabel="Seçilenlere ata"
              triggerVariant="secondary"
              disabled={visibleSelectedIds.length === 0 || exceedsLimit}
              onCompleted={handleAssignCompleted}
            />
          </div>

          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col" className={styles.select_col}>
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      className={styles.checkbox}
                      checked={allSelected}
                      disabled={selectableItems.length === 0}
                      onChange={toggleAll}
                      aria-label="Tümünü seç"
                    />
                  </th>
                  <th scope="col">Ürün adı</th>
                  <th scope="col">Ekip</th>
                  <th scope="col">Sprint</th>
                  <th scope="col">Dönem</th>
                  <th scope="col">Olgunluk</th>
                  <th scope="col">İçerik</th>
                  <th scope="col">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {shownItems.map((item) => {
                  const productName = item.name?.trim() || "İsimsiz ürün";
                  return (
                    <tr key={item.id}>
                      <td className={styles.select_col}>
                        <input
                          type="checkbox"
                          className={styles.checkbox}
                          checked={selectedIdSet.has(item.id)}
                          disabled={!item.can_assign}
                          onChange={() => toggleRow(item.id)}
                          aria-label={`${productName} ürününü seç`}
                        />
                      </td>
                      <td>
                        <Link href={`/review/${item.id}`}>{productName}</Link>
                      </td>
                      <td>
                        {item.missing_team ? (
                          <span className={`${badge.badge} ${badge.danger}`}>Eksik</span>
                        ) : (
                          <div className={styles.team_cell}>
                            <span>{item.team_name ?? "—"}</span>
                            {item.team_is_active === false ? (
                              <span className={badge.badge}>Pasif</span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td>
                        <SprintCell item={item} />
                      </td>
                      <td>
                        {/* Dönem "Ata" penceresinden (tekli/toplu, T-085) ya da inceleme sayfasındaki dönem
                            formundan (T-092) atanır; bağlantı ikincisine gider. */}
                        {item.missing_period ? (
                          <div className={styles.cell_stack}>
                            <span className={`${badge.badge} ${badge.danger}`}>Eksik</span>
                            <Link
                              href={`/review/${item.id}`}
                              aria-label={`${productName} için dönemi ata`}
                              className={ui.small}
                            >
                              Dönemi ata
                            </Link>
                          </div>
                        ) : (
                          (item.period_name ?? "—")
                        )}
                      </td>
                      <td>
                        {item.missing_maturity ? (
                          <div className={styles.cell_stack}>
                            <span className={`${badge.badge} ${badge.danger}`}>Eksik</span>
                            {!item.can_assign_maturity ? (
                              <span className={`${ui.small} ${ui.muted}`}>
                                {MATURITY_REQUIRES_PASSIVE_TEAM}
                              </span>
                            ) : null}
                          </div>
                        ) : item.maturity ? (
                          <span className={badge.badge}>{MATURITY_LABELS[item.maturity]}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <ContentCell item={item} />
                      </td>
                      <td>
                        {item.can_assign ? (
                          <AssignMissingInfoDialog
                            mode="single"
                            products={[item]}
                            teams={data.teams}
                            sprints={data.sprints}
                            periods={data.periods}
                            maturityLevels={data.maturity_levels}
                            triggerLabel="Ata"
                            triggerVariant="text"
                            triggerAriaLabel={`${productName} için eksik bilgi ata`}
                            onCompleted={handleAssignCompleted}
                          />
                        ) : (
                          // Kategori, kapak ve açıklama Program Ekibi'nce düzenlenmez; inceleme
                          // önizlemesi her durumda açılır (T-172).
                          <Link
                            href={`/review/${item.id}`}
                            aria-label={`${productName} ürününü incele`}
                          >
                            İncele
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {hiddenCount > 0 ? (
            <div className={styles.more}>
              <Button
                variant="secondary"
                onClick={() => setExpanded(true)}
                aria-label={`${hiddenCount} ürün daha göster`}
              >
                {showMoreLabel(hiddenCount)}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
