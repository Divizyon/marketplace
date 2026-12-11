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

/**
 * Yalnızca sunucuda okunan, isteğe bağlı değişkenler (Tech Lead onayı, 7 Ara · T-014 / #64).
 * `required()` kullanılmaz: CI ve yerel build bu değerler olmadan da çalışır. İstek anında okunur;
 * değerler tarayıcı koduna girmez (NEXT_PUBLIC_ değildir) ve loglara yazılmaz.
 *  - MARKETPLACE_SUBMISSION_PROOF_KEY: incelemeye gönderim kanıtının imza anahtarı (divizyon-veri
 *    docs/marketplace/urun-gonderimi.md). Eksikse gönderim kapalıdır; geri çekme etkilenmez.
 *  - MARKETPLACE_APPROVAL_PROOF_KEY: yayın onayı bağlantı kanıtının imza anahtarı (divizyon-veri
 *    docs/marketplace/yayin-onayi.md · T-020). Vault'taki `marketplace_approval_proof_key` ile aynı
 *    metin; her ortamda ayrı. Eksikse yayın onayı kapalıdır; ret etkilenmez.
 *  - SLACK_REVIEW_WEBHOOK_URL: Program Ekibi'ne gönderim bildirimi. Eksikse bildirim atlanır.
 *  - PROGRAM_API_SLACK_WEBHOOK_URL: Program İzleme API'si hata bildirimi (E5 · T-082); dev ve
 *    demo için ayrı webhook. Eksikse bildirim atlanır.
 * TODO: .env.example satırları DevOps tarafından eklenecek (.env* dosyaları onaysız değişmez).
 */
export function optionalServerEnv() {
  return {
    MARKETPLACE_SUBMISSION_PROOF_KEY: process.env.MARKETPLACE_SUBMISSION_PROOF_KEY || undefined,
    MARKETPLACE_APPROVAL_PROOF_KEY: process.env.MARKETPLACE_APPROVAL_PROOF_KEY || undefined,
    SLACK_REVIEW_WEBHOOK_URL: process.env.SLACK_REVIEW_WEBHOOK_URL || undefined,
    PROGRAM_API_SLACK_WEBHOOK_URL: process.env.PROGRAM_API_SLACK_WEBHOOK_URL || undefined,
  };
}
