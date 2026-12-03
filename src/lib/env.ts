/**
 * Ortam değişkenleri tek yerden ve doğrulanarak okunur.
 * Eksik değer varsa uygulama anlaşılır bir hatayla durur.
 * Yeni değişken = buraya + .env.example'a + README'ye.
 *
 * Not: Çalışma anı doğrulama kütüphanesi henüz seçilmedi (AGENTS.md · Açık konular); bu yüzden elle doğrulanır.
 */
function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Ortam değişkeni eksik: ${name}. .env.example dosyasını .env.local olarak kopyalayın.`,
    );
  }
  return value;
}

function requiredUrl(name: string, value: string | undefined): string {
  const v = required(name, value);
  try {
    new URL(v);
  } catch {
    throw new Error(`Ortam değişkeni geçerli bir URL değil: ${name}`);
  }
  return v;
}

// NEXT_PUBLIC_ değişkenleri derlemede koda gömülür; bu yüzden process.env.X açıkça yazılır.
export const env = {
  NEXT_PUBLIC_SUPABASE_URL: requiredUrl(
    "NEXT_PUBLIC_SUPABASE_URL",
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  ),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ),
} as const;
