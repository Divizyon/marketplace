/**
 * VERİTABANI TİPLERİ — ELLE DÜZENLENMEZ.
 *
 * Gerçek tipler divizyon-veri pipeline'ından gelir:  npm run db:types
 * (ADR v8 §4.1, AGENTS.md · Komutlar). `marketplace` şeması Tech Lead tarafından kurulacak (2 Ara hedefi kaçtı, yeni tarih belirlenecek).
 *
 * ⚠️ ŞU ANKİ İÇERİK YER TUTUCUDUR: iskeletin derlenebilmesi için ADR v8 §2 / §4.4'e göre
 * tahmini `products` tablosu yazıldı. Pipeline çıktısı geldiğinde bu dosyanın tamamı değişir.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  marketplace: {
    Tables: {
      products: {
        Row: {
          id: string;
          ekip_id: string;
          slug: string;
          name: string;
          summary: string;
          description: string;
          category: string;
          maturity: "demo" | "beta" | "live" | "discontinued" | null;
          status: "taslak" | "inceleme_bekliyor" | "yayinda" | "yayindan_kaldirildi" | "arsivlendi";
          published_at: string | null;
          guncellenme_zamani: string;
          silindi_mi: boolean;
        };
        Insert: {
          id?: string;
          ekip_id: string;
          slug: string;
          name?: string;
          summary?: string;
          description?: string;
          category?: string;
          maturity?: "demo" | "beta" | "live" | "discontinued" | null;
          status?: "taslak" | "inceleme_bekliyor" | "yayinda" | "yayindan_kaldirildi" | "arsivlendi";
          published_at?: string | null;
          guncellenme_zamani?: string;
          silindi_mi?: boolean;
        };
        Update: Partial<Database["marketplace"]["Tables"]["products"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type MarketplaceTable<T extends keyof Database["marketplace"]["Tables"]> =
  Database["marketplace"]["Tables"][T]["Row"];
