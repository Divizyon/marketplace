import type { ReactNode } from "react";
import { Notice } from "@/shared/ui/Notice";
import type { EditMode } from "../edit-rules";
import notice from "./notice.module.css";

const MESSAGES: Record<Exclude<EditMode, "open">, { title: string; text: string }> = {
  locked: {
    title: "Ürün incelemede",
    text: "Ürün İnceleme Bekliyor durumunda; alanlar kilitli ve kaydetme yapılamaz. Program Ekibi'nin kararını bekleyin ya da başvuruyu geri çekin.",
  },
  // Düzenleme ekranı yayındaki ürünü revizyon formuyla açar; bağlantılar ekranı da yayındaki üründe
  // revizyona yazar (T-009). Bu mesajı yalnızca bağlantılar ekranı, güncelleme incelemedeyken gösterir.
  revision: {
    title: "Güncelleme incelemede",
    text: "Program Ekibi karar verene kadar bağlantılar ve video değiştirilemez; vitrinde yayındaki bağlantılar görünür. Değişiklik yapmak için ürün sayfasından güncellemeyi geri çekin.",
  },
  archived: {
    title: "Ürün arşivde",
    text: "Arşivlenen ürün düzenlenemez. Arşivden çıkarma yalnızca Program Ekibi'ndedir.",
  },
};

/**
 * Saf bileşen: formun açılmadığı durumlarda nedenini açıklar (AC-1.1.2-04). `children`: duruma
 * özgü işlem (incelemedeki üründe "Başvuruyu Geri Çek" · AC-1.5.2-05).
 */
export function LockedNotice({
  mode,
  children,
}: {
  mode: Exclude<EditMode, "open">;
  children?: ReactNode;
}) {
  const { title, text } = MESSAGES[mode];
  return (
    <Notice role="status" tone="info" title={<h2 className={notice.heading}>{title}</h2>}>
      <p>{text}</p>
      {children}
    </Notice>
  );
}
