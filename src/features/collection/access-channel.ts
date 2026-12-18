/** Koleksiyon sayfasının ziyaret kanalı (T-132). Gömme (`embed`) T-131'de sayılır. */
export type VisitChannel = "page" | "qr";

/** QR kodu `?via=qr` taşır; diğer her değer sayfa ziyaretidir. */
export function visit_channel(via: unknown): VisitChannel {
  return via === "qr" ? "qr" : "page";
}
