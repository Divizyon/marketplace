/**
 * VERİTABANI TİPLERİ — GEÇİCİ, ELLE YAZILDI.
 *
 * `marketplace` şema belgesi v1'e (Tech Lead onayı, 4 Ara 2026) göre elle yazıldı; veritabanı
 * henüz kurulmadı. Migration divizyon-veri'de yapılıp dev'e çıkınca bu dosyanın tamamı
 * `npm run db:types` çıktısıyla değişir (ADR v8 §4.1, AGENTS.md · Komutlar). Elle düzenleme
 * yalnızca şema belgesi değişirse yapılır.
 *
 * Varsayımlar (pipeline çıktısında farklı olabilir):
 *  - `check` kısıtlı kolonlar union tip olarak yazıldı; üretilen tiplerde `string` olabilir.
 *  - `id`, `created_at`, `guncellenme_zamani`, `status`, `silindi_mi`, `is_owner` Insert'te
 *    isteğe bağlı: veritabanında varsayılan değer olduğu varsayıldı.
 *  - `users` şemasına giden referanslar (`katilimci_id`, `ekip_id`, `sprint_id`, `actor_id`)
 *    uuid string yazıldı; `users` tablo/kolon adları ve `actor_id`'nin Program Ekibi için hangi
 *    kimliği tuttuğu Tech Lead görüşmesinde (5 Ara) netleşecek. Şemalar arası olduğu için
 *    Relationships'te yer almazlar.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type ProductStatus = "taslak" | "inceleme_bekliyor" | "yayinda" | "yayindan_kaldirildi" | "arsivlendi";
type Maturity = "demo" | "beta" | "live" | "discontinued";
type RevisionStatus = "draft" | "pending" | "approved" | "rejected" | "withdrawn" | "cancelled";
type ImageKind = "cover" | "gallery";
type LinkType = "live_demo" | "app_store" | "play_store" | "source_code" | "docs";
type LinkCheckStatus = "ok" | "failed";
type ActivityAction =
  // Ürün durumu
  | "created"
  | "submitted"
  | "withdrawn"
  | "published"
  | "rejected"
  | "unpublished"
  | "archived"
  | "unarchived"
  | "deleted"
  // Revizyon
  | "revision_submitted"
  | "revision_withdrawn"
  | "revision_approved"
  | "revision_rejected"
  // İncelemesiz güncelleme
  | "maturity_changed"
  | "member_role_changed"
  // Ürün ekibi
  | "member_added"
  | "member_removed"
  | "member_left"
  | "ownership_transferred";

/** Sözlük tablolarının ortak biçimi: code (birincil anahtar), label (Türkçe), position. */
type DictionaryTable = {
  Row: { code: string; label: string; position: number };
  Insert: { code: string; label: string; position: number };
  Update: { code?: string; label?: string; position?: number };
  Relationships: [];
};

type Tables = Database["marketplace"]["Tables"];

export type Database = {
  marketplace: {
    Tables: {
      products: {
        Row: {
          id: string;
          ekip_id: string;
          slug: string | null;
          name: string | null;
          summary: string | null;
          description: string | null;
          category: string | null;
          platform: string | null;
          source: string | null;
          sprint_id: string | null;
          partner_id: string | null;
          maturity: Maturity | null;
          support_email: string | null;
          video_url: string | null;
          status: ProductStatus;
          rejection_reason: string | null;
          rejected_fields: string[] | null;
          unpublish_reason: string | null;
          submitted_at: string | null;
          published_at: string | null;
          created_at: string;
          guncellenme_zamani: string;
          silindi_mi: boolean;
        };
        Insert: {
          id?: string;
          ekip_id: string;
          slug?: string | null;
          name?: string | null;
          summary?: string | null;
          description?: string | null;
          category?: string | null;
          platform?: string | null;
          source?: string | null;
          sprint_id?: string | null;
          partner_id?: string | null;
          maturity?: Maturity | null;
          support_email?: string | null;
          video_url?: string | null;
          status?: ProductStatus;
          rejection_reason?: string | null;
          rejected_fields?: string[] | null;
          unpublish_reason?: string | null;
          submitted_at?: string | null;
          published_at?: string | null;
          created_at?: string;
          guncellenme_zamani?: string;
          silindi_mi?: boolean;
        };
        Update: Partial<Tables["products"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "products_category_fkey";
            columns: ["category"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "products_platform_fkey";
            columns: ["platform"];
            isOneToOne: false;
            referencedRelation: "platforms";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "products_source_fkey";
            columns: ["source"];
            isOneToOne: false;
            referencedRelation: "sources";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "products_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_maturity_fkey";
            columns: ["maturity"];
            isOneToOne: false;
            referencedRelation: "maturity_levels";
            referencedColumns: ["code"];
          },
        ];
      };
      product_members: {
        Row: {
          product_id: string;
          katilimci_id: string;
          project_role: string | null;
          is_owner: boolean;
          created_at: string;
        };
        Insert: {
          product_id: string;
          katilimci_id: string;
          project_role?: string | null;
          is_owner?: boolean;
          created_at?: string;
        };
        Update: Partial<Tables["product_members"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "product_members_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_members_project_role_fkey";
            columns: ["project_role"];
            isOneToOne: false;
            referencedRelation: "project_roles";
            referencedColumns: ["code"];
          },
        ];
      };
      product_revisions: {
        Row: {
          id: string;
          product_id: string;
          status: RevisionStatus;
          changes: Json;
          changed_fields: string[] | null;
          rejection_reason: string | null;
          rejected_fields: string[] | null;
          created_at: string;
          submitted_at: string | null;
          decided_at: string | null;
          guncellenme_zamani: string;
        };
        Insert: {
          id?: string;
          product_id: string;
          status?: RevisionStatus;
          changes: Json;
          changed_fields?: string[] | null;
          rejection_reason?: string | null;
          rejected_fields?: string[] | null;
          created_at?: string;
          submitted_at?: string | null;
          decided_at?: string | null;
          guncellenme_zamani?: string;
        };
        Update: Partial<Tables["product_revisions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "product_revisions_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_images: {
        Row: {
          id: string;
          product_id: string;
          storage_key: string;
          kind: ImageKind;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          product_id: string;
          storage_key: string;
          kind: ImageKind;
          position: number;
          created_at?: string;
        };
        Update: Partial<Tables["product_images"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_links: {
        Row: {
          product_id: string;
          link_type: LinkType;
          title: string;
          url: string;
          check_status: LinkCheckStatus | null;
          checked_at: string | null;
        };
        Insert: {
          product_id: string;
          link_type: LinkType;
          title: string;
          url: string;
          check_status?: LinkCheckStatus | null;
          checked_at?: string | null;
        };
        Update: Partial<Tables["product_links"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "product_links_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_links_link_type_fkey";
            columns: ["link_type"];
            isOneToOne: false;
            referencedRelation: "link_types";
            referencedColumns: ["code"];
          },
        ];
      };
      /** Yalnızca eklenir; güncellenmez, silinmez (şema belgesi §6). */
      activity_log: {
        Row: {
          id: number;
          product_id: string;
          revision_id: string | null;
          actor_id: string;
          action: ActivityAction;
          details: Json | null;
          created_at: string;
        };
        Insert: {
          id?: number;
          product_id: string;
          revision_id?: string | null;
          actor_id: string;
          action: ActivityAction;
          details?: Json | null;
          created_at?: string;
        };
        Update: Partial<Tables["activity_log"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "activity_log_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_log_revision_id_fkey";
            columns: ["revision_id"];
            isOneToOne: false;
            referencedRelation: "product_revisions";
            referencedColumns: ["id"];
          },
        ];
      };
      product_technologies: {
        Row: { product_id: string; technology_code: string };
        Insert: { product_id: string; technology_code: string };
        Update: Partial<Tables["product_technologies"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "product_technologies_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_technologies_technology_code_fkey";
            columns: ["technology_code"];
            isOneToOne: false;
            referencedRelation: "technologies";
            referencedColumns: ["code"];
          },
        ];
      };
      partners: {
        Row: { id: string; name: string; created_at: string };
        Insert: { id?: string; name: string; created_at?: string };
        Update: Partial<Tables["partners"]["Insert"]>;
        Relationships: [];
      };
      categories: DictionaryTable;
      platforms: DictionaryTable;
      sources: DictionaryTable;
      /** Ek alan `description`: metni PO verecek; belgede zorunluluğu yazmadığı için nullable. */
      maturity_levels: {
        Row: DictionaryTable["Row"] & { description: string | null };
        Insert: DictionaryTable["Insert"] & { description?: string | null };
        Update: DictionaryTable["Update"] & { description?: string | null };
        Relationships: [];
      };
      project_roles: DictionaryTable;
      link_types: DictionaryTable;
      technologies: DictionaryTable;
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type MarketplaceTable<T extends keyof Database["marketplace"]["Tables"]> =
  Database["marketplace"]["Tables"][T]["Row"];
