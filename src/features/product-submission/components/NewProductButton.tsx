import Link from "next/link";

/**
 * "Yeni Ürün Oluştur" (AC-1.1.1-09). Saf bileşen: yetki kararını sayfa `lib/auth` ile verir
 * (canCreateProduct) ve prop olarak geçirir; yetkisiz kullanıcıya hiç görünmez.
 * Görünmemesi tek başına koruma değildir: /products/new ve saveDraft ayrıca kontrol eder.
 */
export function NewProductButton({ canCreate }: { canCreate: boolean }) {
  if (!canCreate) return null;
  return (
    <Link href="/products/new" style={{ alignSelf: "flex-start" }}>
      Yeni Ürün Oluştur
    </Link>
  );
}
