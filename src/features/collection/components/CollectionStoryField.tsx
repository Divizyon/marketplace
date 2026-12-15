"use client";

import { useState } from "react";
import { MarkdownDescription } from "@/shared/product-detail/MarkdownDescription";
import { Button } from "@/shared/ui/Button";
import { WarningIcon } from "@/shared/ui/icons";
import form from "@/shared/ui/form.module.css";
import ui from "@/shared/ui/layout.module.css";
import { COLLECTION_LIMITS } from "../types";
import { CollectionCountedField } from "./CollectionCountedField";
import styles from "./CollectionStoryField.module.css";

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  error?: string;
};

/**
 * Koleksiyon hikâyesi (AC-8.1.3-01): Markdown alanı ve önizlemesi. Önizleme ürün açıklamasıyla aynı
 * bileşeni kullanır (docs/kararlar.md · B-17): ham HTML gösterilmez, kod çalışmaz.
 */
export function CollectionStoryField({ value, onValueChange, error }: Props) {
  const [preview, setPreview] = useState(false);
  return (
    <div className={ui.stack_tight}>
      {preview ? (
        <div className={form.field}>
          <span className={form.label}>Hikâye önizlemesi</span>
          <div data-testid="story-preview" className={styles.preview}>
            {value.trim() ? (
              <MarkdownDescription source={value} />
            ) : (
              <span className={ui.muted}>Hikâye boş.</span>
            )}
          </div>
          {/* Alan önizlemede gizli olsa da hatası görünmeli. */}
          {error ? (
            <p role="alert" className={form.error}>
              <WarningIcon size={16} />
              <span>{error}</span>
            </p>
          ) : null}
        </div>
      ) : (
        <CollectionCountedField
          label="Hikâye"
          name="story_markdown"
          value={value}
          onValueChange={onValueChange}
          max={COLLECTION_LIMITS.story_max}
          multiline
          rows={10}
          error={error}
        />
      )}
      <p className={form.help}>
        Ürünlerin neden bir arada olduğunu anlat. Markdown ile başlık, kalın, italik, liste ve https
        bağlantısı ekleyebilirsin.
      </p>
      <div>
        <Button variant="secondary" onClick={() => setPreview((shown) => !shown)}>
          {preview ? "Düzenlemeye dön" : "Önizle"}
        </Button>
      </div>
    </div>
  );
}
