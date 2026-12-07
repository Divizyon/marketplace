import type { EditMode } from "../edit-rules";

const MESSAGES: Record<Exclude<EditMode, "open">, { title: string; text: string }> = {
  locked: {
    title: "Ürün incelemede",
    text: "Ürün İnceleme Bekliyor durumunda; alanlar kilitli ve kaydetme yapılamaz. Program Ekibi'nin kararını bekleyin ya da başvuruyu geri çekin.",
  },
  // Düzenleme ekranı yayındaki ürünü revizyon formuyla açar; bu mesajı yalnızca bağlantılar
  // ekranı gösterir (bağlantı revizyonu sonraki adım · T-006).
  revision: {
    title: "Yayındaki ürün",
    text: "Yayındaki ürünün bağlantıları henüz buradan güncellenemez; bağlantı güncellemesi sonraki adımda gelecek.",
  },
  archived: {
    title: "Ürün arşivde",
    text: "Arşivlenen ürün düzenlenemez. Arşivden çıkarma yalnızca Program Ekibi'ndedir.",
  },
};

/** Saf bileşen: formun açılmadığı durumlarda nedenini açıklar (AC-1.1.2-04). */
export function LockedNotice({ mode }: { mode: Exclude<EditMode, "open"> }) {
  const { title, text } = MESSAGES[mode];
  return (
    <section role="status" className="stack">
      <h2>{title}</h2>
      <p>{text}</p>
    </section>
  );
}
