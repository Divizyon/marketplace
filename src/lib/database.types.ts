export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  marketplace: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: Json | null
          id: number
          product_id: string
          revision_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: Json | null
          id?: never
          product_id: string
          revision_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: Json | null
          id?: never
          product_id?: string
          revision_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "activity_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "product_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          code: string
          label: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          label: string
          position: number
        }
        Update: {
          code?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
      collection_activity_log: {
        Row: {
          action: string
          actor_id: string | null
          collection_id: string
          created_at: string
          entity: string
          id: number
          new_status: string | null
          previous_status: string | null
          product_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          collection_id: string
          created_at?: string
          entity: string
          id?: never
          new_status?: string | null
          previous_status?: string | null
          product_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          collection_id?: string
          created_at?: string
          entity?: string
          id?: never
          new_status?: string | null
          previous_status?: string | null
          product_id?: string | null
        }
        Relationships: []
      }
      collection_daily_stats: {
        Row: {
          channel: string
          collection_id: string
          day: string
          views: number
        }
        ComputedFields: never
        Insert: {
          channel: string
          collection_id: string
          day: string
          views: number
        }
        Update: {
          channel?: string
          collection_id?: string
          day?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "collection_daily_stats_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_daily_stats_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "public_collections"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_product_daily_stats: {
        Row: {
          clicks: number
          collection_id: string
          day: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          clicks: number
          collection_id: string
          day: string
          product_id: string
        }
        Update: {
          clicks?: number
          collection_id?: string
          day?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_product_daily_stats_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_product_daily_stats_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "public_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_product_daily_stats_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "collection_product_daily_stats_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_product_daily_stats_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_products: {
        Row: {
          collection_id: string
          curator_note: string | null
          is_excluded: boolean
          is_pinned: boolean
          position: number | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          curator_note?: string | null
          is_excluded?: boolean
          is_pinned?: boolean
          position?: number | null
          product_id: string
        }
        Update: {
          collection_id?: string
          curator_note?: string | null
          is_excluded?: boolean
          is_pinned?: boolean
          position?: number | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_products_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_products_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "public_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "collection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_rules: {
        Row: {
          category: string | null
          collection_id: string
          maturity: string | null
          period_id: string | null
          platform: string | null
          sort_by: string
          source: string | null
          sprint_id: number | null
          technology: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          collection_id: string
          maturity?: string | null
          period_id?: string | null
          platform?: string | null
          sort_by?: string
          source?: string | null
          sprint_id?: number | null
          technology?: string | null
        }
        Update: {
          category?: string | null
          collection_id?: string
          maturity?: string | null
          period_id?: string | null
          platform?: string | null
          sort_by?: string
          source?: string | null
          sprint_id?: number | null
          technology?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "collection_rules_category_fkey"
            columns: ["category"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "collection_rules_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: true
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_rules_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: true
            referencedRelation: "public_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_rules_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "maturity_levels"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "collection_rules_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "public_team_maturity"
            referencedColumns: ["maturity"]
          },
          {
            foreignKeyName: "collection_rules_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_rules_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_rules_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "collection_rules_platform_fkey"
            columns: ["platform"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "collection_rules_source_fkey"
            columns: ["source"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "collection_rules_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "public_showcase_sprints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_rules_technology_fkey"
            columns: ["technology"]
            isOneToOne: false
            referencedRelation: "public_team_technologies"
            referencedColumns: ["technology_code"]
          },
          {
            foreignKeyName: "collection_rules_technology_fkey"
            columns: ["technology"]
            isOneToOne: false
            referencedRelation: "technologies"
            referencedColumns: ["code"]
          },
        ]
      }
      collections: {
        Row: {
          allow_embed: boolean
          area: string | null
          color_theme: string | null
          cover_path: string | null
          created_at: string
          description: string | null
          ends_on: string | null
          first_published_at: string | null
          id: string
          is_featured: boolean
          kind: string
          period_id: string | null
          slug: string
          sprint_id: number | null
          starts_on: string | null
          status: string
          story_markdown: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_embed?: boolean
          area?: string | null
          color_theme?: string | null
          cover_path?: string | null
          created_at?: string
          description?: string | null
          ends_on?: string | null
          first_published_at?: string | null
          id?: string
          is_featured?: boolean
          kind: string
          period_id?: string | null
          slug?: string
          sprint_id?: number | null
          starts_on?: string | null
          status?: string
          story_markdown?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          allow_embed?: boolean
          area?: string | null
          color_theme?: string | null
          cover_path?: string | null
          created_at?: string
          description?: string | null
          ends_on?: string | null
          first_published_at?: string | null
          id?: string
          is_featured?: boolean
          kind?: string
          period_id?: string | null
          slug?: string
          sprint_id?: number | null
          starts_on?: string | null
          status?: string
          story_markdown?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collections_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collections_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collections_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "collections_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "public_showcase_sprints"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_attempts: {
        Row: {
          created_at: string
          id: number
          recipient_id: string
          sender_email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          recipient_id: string
          sender_email: string
        }
        Update: {
          created_at?: string
          id?: never
          recipient_id?: string
          sender_email?: string
        }
        Relationships: []
      }
      contact_blocks: {
        Row: {
          blocked_email: string
          created_at: string
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_email: string
          created_at?: string
          recipient_id: string
        }
        Update: {
          blocked_email?: string
          created_at?: string
          recipient_id?: string
        }
        Relationships: []
      }
      contact_requests: {
        Row: {
          created_at: string
          id: string
          message: string
          recipient_id: string
          sender_email: string
          sender_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          recipient_id: string
          sender_email: string
          sender_name: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          recipient_id?: string
          sender_email?: string
          sender_name?: string
        }
        Relationships: []
      }
      editors_picks: {
        Row: {
          picked_at: string
          picked_by: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          picked_at?: string
          picked_by: string
          product_id: string
        }
        Update: {
          picked_at?: string
          picked_by?: string
          product_id?: string
        }
        Relationships: []
      }
      link_types: {
        Row: {
          code: string
          label: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          label: string
          position: number
        }
        Update: {
          code?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
      maturity_levels: {
        Row: {
          code: string
          description: string | null
          label: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          description?: string | null
          label: string
          position: number
        }
        Update: {
          code?: string
          description?: string | null
          label?: string
          position?: number
        }
        Relationships: []
      }
      partners: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      periods: {
        Row: {
          created_at: string
          ends_on: string
          id: string
          is_deleted: boolean
          name: string
          starts_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on: string
          id?: string
          is_deleted?: boolean
          name: string
          starts_on: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          ends_on?: string
          id?: string
          is_deleted?: boolean
          name?: string
          starts_on?: string
          updated_at?: string
        }
        Relationships: []
      }
      platforms: {
        Row: {
          code: string
          label: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          label: string
          position: number
        }
        Update: {
          code?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
      product_daily_views: {
        Row: {
          day: string
          product_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          day?: string
          product_id: string
          views?: number
        }
        Update: {
          day?: string
          product_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_daily_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_daily_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_daily_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_guest_members: {
        Row: {
          created_at: string
          full_name: string
          id: string
          matched_user_id: string | null
          name_visibility_granted_at: string | null
          name_visibility_granted_by: string | null
          position: number
          product_id: string
          project_role: string | null
          show_name_in_showcase: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          matched_user_id?: string | null
          name_visibility_granted_at?: string | null
          name_visibility_granted_by?: string | null
          position?: number
          product_id: string
          project_role?: string | null
          show_name_in_showcase?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          matched_user_id?: string | null
          name_visibility_granted_at?: string | null
          name_visibility_granted_by?: string | null
          position?: number
          product_id?: string
          project_role?: string | null
          show_name_in_showcase?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_guest_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_guest_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_guest_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_guest_members_project_role_fkey"
            columns: ["project_role"]
            isOneToOne: false
            referencedRelation: "project_roles"
            referencedColumns: ["code"]
          },
        ]
      }
      product_images: {
        Row: {
          created_at: string
          id: string
          kind: string
          position: number
          product_id: string
          storage_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          position: number
          product_id: string
          storage_key: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          position?: number
          product_id?: string
          storage_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_links: {
        Row: {
          check_status: string | null
          checked_at: string | null
          link_type: string
          product_id: string
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          check_status?: string | null
          checked_at?: string | null
          link_type: string
          product_id: string
          title: string
          url: string
        }
        Update: {
          check_status?: string | null
          checked_at?: string | null
          link_type?: string
          product_id?: string
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_links_link_type_fkey"
            columns: ["link_type"]
            isOneToOne: false
            referencedRelation: "link_types"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "product_links_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_links_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_links_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_maturity_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: number
          is_baseline: boolean
          new_maturity: string | null
          previous_maturity: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at: string
          changed_by?: string | null
          id?: never
          is_baseline?: boolean
          new_maturity?: string | null
          previous_maturity?: string | null
          product_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          is_baseline?: boolean
          new_maturity?: string | null
          previous_maturity?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_maturity_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_maturity_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_maturity_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_members: {
        Row: {
          created_at: string
          is_owner: boolean
          product_id: string
          project_role: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_owner?: boolean
          product_id: string
          project_role?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          is_owner?: boolean
          product_id?: string
          project_role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_members_project_role_fkey"
            columns: ["project_role"]
            isOneToOne: false
            referencedRelation: "project_roles"
            referencedColumns: ["code"]
          },
        ]
      }
      product_past_periods: {
        Row: {
          is_past_period: boolean
          product_id: string
        }
        ComputedFields: never
        Insert: {
          is_past_period?: boolean
          product_id: string
        }
        Update: {
          is_past_period?: boolean
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_past_periods_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_past_periods_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_past_periods_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_platforms: {
        Row: {
          platform_code: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          platform_code: string
          product_id: string
        }
        Update: {
          platform_code?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_platforms_platform_code_fkey"
            columns: ["platform_code"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "product_platforms_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_platforms_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_platforms_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_revisions: {
        Row: {
          changed_fields: string[] | null
          changes: NonNullable<Json>
          created_at: string
          decided_at: string | null
          id: string
          product_id: string
          rejected_fields: string[] | null
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          changed_fields?: string[] | null
          changes: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          id?: string
          product_id: string
          rejected_fields?: string[] | null
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          changed_fields?: string[] | null
          changes?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          id?: string
          product_id?: string
          rejected_fields?: string[] | null
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_revisions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_revisions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_revisions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_technologies: {
        Row: {
          product_id: string
          technology_code: string
        }
        ComputedFields: never
        Insert: {
          product_id: string
          technology_code: string
        }
        Update: {
          product_id?: string
          technology_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_technologies_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_technologies_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_technologies_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_technologies_technology_code_fkey"
            columns: ["technology_code"]
            isOneToOne: false
            referencedRelation: "public_team_technologies"
            referencedColumns: ["technology_code"]
          },
          {
            foreignKeyName: "product_technologies_technology_code_fkey"
            columns: ["technology_code"]
            isOneToOne: false
            referencedRelation: "technologies"
            referencedColumns: ["code"]
          },
        ]
      }
      products: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          is_deleted: boolean
          maturity: string | null
          name: string | null
          partner_id: string | null
          period_id: string | null
          platform: string | null
          published_at: string | null
          rejected_fields: string[] | null
          rejection_reason: string | null
          slug: string | null
          source: string | null
          sprint_id: number | null
          status: string
          submitted_at: string | null
          summary: string | null
          support_email: string | null
          team_id: string | null
          unpublish_reason: string | null
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_deleted?: boolean
          maturity?: string | null
          name?: string | null
          partner_id?: string | null
          period_id?: string | null
          platform?: string | null
          published_at?: string | null
          rejected_fields?: string[] | null
          rejection_reason?: string | null
          slug?: string | null
          source?: string | null
          sprint_id?: number | null
          status?: string
          submitted_at?: string | null
          summary?: string | null
          support_email?: string | null
          team_id?: string | null
          unpublish_reason?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_deleted?: boolean
          maturity?: string | null
          name?: string | null
          partner_id?: string | null
          period_id?: string | null
          platform?: string | null
          published_at?: string | null
          rejected_fields?: string[] | null
          rejection_reason?: string | null
          slug?: string | null
          source?: string | null
          sprint_id?: number | null
          status?: string
          submitted_at?: string | null
          summary?: string | null
          support_email?: string | null
          team_id?: string | null
          unpublish_reason?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_fkey"
            columns: ["category"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "maturity_levels"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "public_team_maturity"
            referencedColumns: ["maturity"]
          },
          {
            foreignKeyName: "products_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "products_platform_fkey"
            columns: ["platform"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_source_fkey"
            columns: ["source"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "public_showcase_sprints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_maturity"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "products_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_members"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "products_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "products_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_technologies"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "products_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_consent_log: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          new_value: boolean
          old_value: boolean | null
          product_id: string | null
          setting: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          new_value: boolean
          old_value?: boolean | null
          product_id?: string | null
          setting: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          new_value?: boolean
          old_value?: boolean | null
          product_id?: string | null
          setting?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_consent_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "profile_consent_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_consent_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_featured_products: {
        Row: {
          created_at: string
          position: number
          product_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          position: number
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          position?: number
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_featured_products_member_fkey"
            columns: ["product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "product_members"
            referencedColumns: ["product_id", "user_id"]
          },
          {
            foreignKeyName: "profile_featured_products_member_fkey"
            columns: ["product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_products"
            referencedColumns: ["product_id", "user_id"]
          },
          {
            foreignKeyName: "profile_featured_products_member_fkey"
            columns: ["product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_timeline"
            referencedColumns: ["product_id", "user_id"]
          },
        ]
      }
      profile_hidden_products: {
        Row: {
          created_at: string
          product_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_hidden_products_member_fkey"
            columns: ["product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "product_members"
            referencedColumns: ["product_id", "user_id"]
          },
          {
            foreignKeyName: "profile_hidden_products_member_fkey"
            columns: ["product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_products"
            referencedColumns: ["product_id", "user_id"]
          },
          {
            foreignKeyName: "profile_hidden_products_member_fkey"
            columns: ["product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_timeline"
            referencedColumns: ["product_id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          accepts_contact_requests: boolean
          bio: string | null
          created_at: string
          headline: string | null
          is_public: boolean
          short_code: string
          show_badges: boolean
          show_collaborators: boolean
          show_periods: boolean
          show_photo: boolean
          show_timeline: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepts_contact_requests?: boolean
          bio?: string | null
          created_at?: string
          headline?: string | null
          is_public?: boolean
          short_code: string
          show_badges?: boolean
          show_collaborators?: boolean
          show_periods?: boolean
          show_photo?: boolean
          show_timeline?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          accepts_contact_requests?: boolean
          bio?: string | null
          created_at?: string
          headline?: string | null
          is_public?: boolean
          short_code?: string
          show_badges?: boolean
          show_collaborators?: boolean
          show_periods?: boolean
          show_photo?: boolean
          show_timeline?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      project_roles: {
        Row: {
          code: string
          label: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          label: string
          position: number
        }
        Update: {
          code?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
      selection_access_counts: {
        Row: {
          channel: string
          count: number
          day: string
          id: number
          product_id: string | null
          selection_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          count?: number
          day: string
          id?: never
          product_id?: string | null
          selection_id: string
        }
        Update: {
          channel?: string
          count?: number
          day?: string
          id?: never
          product_id?: string | null
          selection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "selection_access_counts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "selection_access_counts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_access_counts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_access_counts_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "public_selections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_access_counts_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "selections"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_activity_log: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: Json | null
          id: number
          selection_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: Json | null
          id?: never
          selection_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: Json | null
          id?: never
          selection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "selection_activity_log_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "public_selections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_activity_log_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "selections"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_presentations: {
        Row: {
          current_product_id: string | null
          is_rehearsal: boolean
          phase: string
          presented_product_ids: string[]
          selection_id: string
          started_at: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          current_product_id?: string | null
          is_rehearsal: boolean
          phase?: string
          presented_product_ids?: string[]
          selection_id: string
          started_at?: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          current_product_id?: string | null
          is_rehearsal?: boolean
          phase?: string
          presented_product_ids?: string[]
          selection_id?: string
          started_at?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "selection_presentations_current_product_id_fkey"
            columns: ["current_product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "selection_presentations_current_product_id_fkey"
            columns: ["current_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_presentations_current_product_id_fkey"
            columns: ["current_product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_presentations_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: true
            referencedRelation: "public_selections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_presentations_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: true
            referencedRelation: "selections"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_products: {
        Row: {
          added_at: string
          added_by: string
          note: string | null
          position: number
          product_id: string
          selection_id: string
          short_code: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by: string
          note?: string | null
          position: number
          product_id: string
          selection_id: string
          short_code?: string
        }
        Update: {
          added_at?: string
          added_by?: string
          note?: string | null
          position?: number
          product_id?: string
          selection_id?: string
          short_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "selection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "selection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_products_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "public_selections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_products_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "selections"
            referencedColumns: ["id"]
          },
        ]
      }
      selections: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          event_date: string
          id: string
          previous_status: string | null
          short_code: string
          status: string
          title: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          event_date: string
          id?: string
          previous_status?: string | null
          short_code: string
          status?: string
          title: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          event_date?: string
          id?: string
          previous_status?: string | null
          short_code?: string
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: []
      }
      sources: {
        Row: {
          code: string
          label: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          label: string
          position: number
        }
        Update: {
          code?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
      team_activity_log: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: Json | null
          id: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: Json | null
          id?: never
          team_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: Json | null
          id?: never
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_activity_log_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_maturity"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_activity_log_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_members"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_activity_log_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_activity_log_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_technologies"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_activity_log_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_activity_log_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_periods: {
        Row: {
          period_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          period_id: string
          team_id: string
        }
        Update: {
          period_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_periods_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_periods_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_periods_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "team_periods_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_maturity"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_periods_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_members"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_periods_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_periods_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_team_technologies"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_periods_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "public_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_periods_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          cover_path: string | null
          created_at: string
          id: string
          is_active: boolean
          logo_path: string | null
          name: string
          slug: string
          squad_id: number | null
          story: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_path?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          logo_path?: string | null
          name: string
          slug: string
          squad_id?: number | null
          story?: string | null
          updated_at?: string
        }
        Update: {
          cover_path?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          logo_path?: string | null
          name?: string
          slug?: string
          squad_id?: number | null
          story?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      technologies: {
        Row: {
          code: string
          label: string
          position: number
        }
        ComputedFields: never
        Insert: {
          code: string
          label: string
          position: number
        }
        Update: {
          code?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
    }
    Views: {
      collection_members: {
        Row: {
          collection_id: string | null
          curator_note: string | null
          position: number | null
          product_id: string | null
          product_status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      pizle_marketplace_maturity_history_v1: {
        Row: {
          changed_at: string | null
          changed_by: string | null
          event_id: number | null
          is_baseline: boolean | null
          new_maturity: string | null
          previous_maturity: string | null
          product_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_maturity_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_maturity_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_maturity_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pizle_marketplace_v1: {
        Row: {
          is_past_period: boolean | null
          maturity: string | null
          member_user_ids: string[] | null
          name: string | null
          product_id: string | null
          product_path: string | null
          published_at: string | null
          source: string | null
          sprint_id: number | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          is_past_period?: never
          maturity?: string | null
          member_user_ids?: never
          name?: string | null
          product_id?: string | null
          product_path?: never
          published_at?: string | null
          source?: string | null
          sprint_id?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          is_past_period?: never
          maturity?: string | null
          member_user_ids?: never
          name?: string | null
          product_id?: string | null
          product_path?: never
          published_at?: string | null
          source?: string | null
          sprint_id?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "maturity_levels"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "public_team_maturity"
            referencedColumns: ["maturity"]
          },
          {
            foreignKeyName: "products_source_fkey"
            columns: ["source"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "public_showcase_sprints"
            referencedColumns: ["id"]
          },
        ]
      }
      public_collection_products: {
        Row: {
          collection_id: string | null
          curator_note: string | null
          position: number | null
          product_id: string | null
          product_status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_collections: {
        Row: {
          allow_embed: boolean | null
          area: string | null
          color_theme: string | null
          cover_path: string | null
          description: string | null
          ends_on: string | null
          id: string | null
          is_featured: boolean | null
          kind: string | null
          slug: string | null
          starts_on: string | null
          story_markdown: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          allow_embed?: boolean | null
          color_theme?: string | null
          cover_path?: string | null
          description?: string | null
          ends_on?: string | null
          id?: string | null
          is_featured?: boolean | null
          kind?: string | null
          slug?: string | null
          starts_on?: string | null
          story_markdown?: string | null
          title?: string | null
        }
        Update: {
          allow_embed?: boolean | null
          color_theme?: string | null
          cover_path?: string | null
          description?: string | null
          ends_on?: string | null
          id?: string | null
          is_featured?: boolean | null
          kind?: string | null
          slug?: string | null
          starts_on?: string | null
          story_markdown?: string | null
          title?: string | null
        }
        Relationships: []
      }
      public_editors_picks: {
        Row: {
          picked_at: string | null
          product_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_periods: {
        Row: {
          ends_on: string | null
          id: string | null
          is_current: boolean | null
          name: string | null
          starts_on: string | null
        }
        ComputedFields: never
        Insert: {
          ends_on?: string | null
          id?: string | null
          is_current?: never
          name?: string | null
          starts_on?: string | null
        }
        Update: {
          ends_on?: string | null
          id?: string | null
          is_current?: never
          name?: string | null
          starts_on?: string | null
        }
        Relationships: []
      }
      public_product_images: {
        Row: {
          kind: string | null
          position: number | null
          product_id: string | null
          storage_key: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      public_product_links: {
        Row: {
          link_type: string | null
          product_id: string | null
          title: string | null
          url: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_links_link_type_fkey"
            columns: ["link_type"]
            isOneToOne: false
            referencedRelation: "link_types"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "product_links_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_links_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_links_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      public_product_members: {
        Row: {
          avatar_url: string | null
          display_name: string | null
          name: string | null
          product_id: string | null
          profile_user_id: string | null
          role_label: string | null
          surname: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_product_platforms: {
        Row: {
          platform_code: string | null
          product_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_platforms_platform_code_fkey"
            columns: ["platform_code"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "product_platforms_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_platforms_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_platforms_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      public_product_technologies: {
        Row: {
          product_id: string | null
          technology_code: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_technologies_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_technologies_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_technologies_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_technologies_technology_code_fkey"
            columns: ["technology_code"]
            isOneToOne: false
            referencedRelation: "public_team_technologies"
            referencedColumns: ["technology_code"]
          },
          {
            foreignKeyName: "product_technologies_technology_code_fkey"
            columns: ["technology_code"]
            isOneToOne: false
            referencedRelation: "technologies"
            referencedColumns: ["code"]
          },
        ]
      }
      public_product_views_30d: {
        Row: {
          product_id: string | null
          views_30d: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_daily_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_daily_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_daily_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      public_products: {
        Row: {
          category: string | null
          description: string | null
          id: string | null
          maturity: string | null
          name: string | null
          name_sort_tr: string | null
          partner_id: string | null
          period_id: string | null
          platform: string | null
          platforms: string[] | null
          published_at: string | null
          slug: string | null
          source: string | null
          sprint_id: number | null
          status: string | null
          summary: string | null
          support_email: string | null
          team_name: string | null
          team_slug: string | null
          updated_at: string | null
          video_url: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_category_fkey"
            columns: ["category"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "maturity_levels"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_maturity_fkey"
            columns: ["maturity"]
            isOneToOne: false
            referencedRelation: "public_team_maturity"
            referencedColumns: ["maturity"]
          },
          {
            foreignKeyName: "products_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "public_team_periods"
            referencedColumns: ["period_id"]
          },
          {
            foreignKeyName: "products_platform_fkey"
            columns: ["platform"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_source_fkey"
            columns: ["source"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "public_showcase_sprints"
            referencedColumns: ["id"]
          },
        ]
      }
      public_profile_badges: {
        Row: {
          code: string | null
          kind: string | null
          label: string | null
          position: number | null
          product_count: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_profile_collaborators: {
        Row: {
          avatar_url: string | null
          collaborator_id: string | null
          name: string | null
          position: number | null
          shared_product_count: number | null
          surname: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_profile_products: {
        Row: {
          featured_position: number | null
          product_id: string | null
          project_role: string | null
          role_label: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_members_project_role_fkey"
            columns: ["project_role"]
            isOneToOne: false
            referencedRelation: "project_roles"
            referencedColumns: ["code"]
          },
        ]
      }
      public_profile_timeline: {
        Row: {
          is_estimated: boolean | null
          kind: string | null
          new_maturity: string | null
          occurred_at: string | null
          period_ends_on: string | null
          period_name: string | null
          period_starts_on: string | null
          previous_maturity: string | null
          previous_project_role: string | null
          previous_role_label: string | null
          product_id: string | null
          project_role: string | null
          role_label: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_members_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
        ]
      }
      public_profiles: {
        Row: {
          accepts_contact_requests: boolean | null
          avatar_url: string | null
          bio: string | null
          headline: string | null
          name: string | null
          short_code: string | null
          show_badges: boolean | null
          show_collaborators: boolean | null
          show_periods: boolean | null
          show_timeline: boolean | null
          surname: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_selection_products: {
        Row: {
          position: number | null
          product_id: string | null
          selection_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "selection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pizle_marketplace_v1"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "selection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_products_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "public_selections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_products_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "selections"
            referencedColumns: ["id"]
          },
        ]
      }
      public_selections: {
        Row: {
          description: string | null
          event_date: string | null
          id: string | null
          short_code: string | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          event_date?: string | null
          id?: string | null
          short_code?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          description?: string | null
          event_date?: string | null
          id?: string | null
          short_code?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      public_showcase_sprints: {
        Row: {
          ends_on: string | null
          id: number | null
          name: string | null
          starts_on: string | null
        }
        ComputedFields: never
        Insert: {
          ends_on?: string | null
          id?: number | null
          name?: string | null
          starts_on?: string | null
        }
        Update: {
          ends_on?: string | null
          id?: number | null
          name?: string | null
          starts_on?: string | null
        }
        Relationships: []
      }
      public_team_maturity: {
        Row: {
          label: string | null
          maturity: string | null
          position: number | null
          product_count: number | null
          team_id: string | null
          team_slug: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_team_members: {
        Row: {
          avatar_url: string | null
          display_name: string | null
          name: string | null
          profile_user_id: string | null
          surname: string | null
          team_id: string | null
          team_slug: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_team_periods: {
        Row: {
          ends_on: string | null
          member_count: number | null
          period_id: string | null
          period_name: string | null
          product_count: number | null
          starts_on: string | null
          team_id: string | null
          team_slug: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_team_technologies: {
        Row: {
          label: string | null
          position: number | null
          product_count: number | null
          team_id: string | null
          team_slug: string | null
          technology_code: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_teams: {
        Row: {
          cover_path: string | null
          id: string | null
          is_active: boolean | null
          logo_path: string | null
          name: string | null
          product_count: number | null
          slug: string | null
          story: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      active_program_start: { Args: { p_date: string }; Returns: string }
      add_product_member: {
        Args: {
          p_product_id: string
          p_project_role: string
          p_user_id: string
        }
        Returns: undefined
      }
      add_selection_product: {
        Args: {
          p_note?: string
          p_product_id: string
          p_selection_id: string
          p_updated_at: string
        }
        Returns: string
      }
      admin_transfer_product_ownership: {
        Args: {
          p_expected_updated_at?: string
          p_matched_guest_member_id?: string
          p_product_id: string
          p_target_user_id: string
        }
        Returns: string
      }
      apply_product_revision: {
        Args: { p_revision_id: string }
        Returns: undefined
      }
      approve_product_revision: {
        Args: {
          p_partner_approved: boolean
          p_revision_id: string
          p_updated_at: string
        }
        Returns: string
      }
      archive_product: {
        Args: { p_product_id: string; p_updated_at: string }
        Returns: string
      }
      archive_program_managed_product: {
        Args: { p_product_id: string; p_reason: string; p_updated_at: string }
        Returns: string
      }
      archive_selection: {
        Args: { p_id: string; p_updated_at: string }
        Returns: string
      }
      assert_approval_link_proof: {
        Args: {
          p_product_id: string
          p_product_version: string
          p_revision_id: string
          p_revision_version: string
        }
        Returns: string
      }
      assert_not_own_team_product: {
        Args: { p_product_id: string }
        Returns: undefined
      }
      assert_period_fields: {
        Args: { p_ends_on: string; p_name: string; p_starts_on: string }
        Returns: undefined
      }
      assert_period_permission: { Args: { p_action: string }; Returns: string }
      assert_publishable_product: {
        Args: { p_product_id: string }
        Returns: undefined
      }
      assert_selection_fields: {
        Args: { p_description: string; p_event_date: string; p_title: string }
        Returns: undefined
      }
      assert_selection_permission: {
        Args: { p_action: string }
        Returns: string
      }
      assert_started_sprint: {
        Args: { p_sprint_id: number }
        Returns: undefined
      }
      can_create_product: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_delete_collection_cover: {
        Args: { p_name: string }
        Returns: boolean
      }
      can_delete_product_image: { Args: { p_name: string }; Returns: boolean }
      can_delete_team_image: { Args: { p_name: string }; Returns: boolean }
      can_edit_team_identity: { Args: { p_team_id: string }; Returns: boolean }
      can_read_collection_cover: { Args: { p_name: string }; Returns: boolean }
      can_read_product_image: { Args: { p_name: string }; Returns: boolean }
      can_read_public_avatar: { Args: { p_name: string }; Returns: boolean }
      can_read_team_image: { Args: { p_name: string }; Returns: boolean }
      can_upload_collection_cover: {
        Args: { p_name: string }
        Returns: boolean
      }
      can_upload_product_image: { Args: { p_name: string }; Returns: boolean }
      can_upload_team_image: { Args: { p_name: string }; Returns: boolean }
      check_link_list: { Args: { p_links: Json }; Returns: undefined }
      check_revision_changes: { Args: { p_changes: Json }; Returns: undefined }
      check_revision_images: {
        Args: { p_complete: boolean; p_images: Json; p_product_id: string }
        Returns: undefined
      }
      check_video_url: { Args: { p_video_url: string }; Returns: undefined }
      close_expired_collections: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      close_selection: {
        Args: { p_id: string; p_updated_at: string }
        Returns: string
      }
      copy_selection: {
        Args: {
          p_event_date: string
          p_id?: string
          p_source_id: string
          p_title: string
        }
        Returns: {
          copied_count: number
          id: string
          skipped_count: number
          updated_at: string
        }[]
      }
      create_draft_product: {
        Args: {
          p_category: string
          p_description: string
          p_id?: string
          p_maturity: string
          p_name: string
          p_partner_id: string
          p_platform: string
          p_platforms?: string[]
          p_slug: string
          p_source: string
          p_sprint_id?: number
          p_summary: string
          p_support_email: string
          p_technologies?: string[]
        }
        Returns: {
          id: string
          updated_at: string
        }[]
      }
      create_past_period_product: {
        Args: {
          p_category?: string
          p_description?: string
          p_maturity?: string
          p_name: string
          p_partner_id?: string
          p_period_id?: string
          p_platform?: string
          p_slug?: string
          p_source?: string
          p_sprint_id?: number
          p_summary?: string
          p_support_email?: string
          p_team_id?: string
          p_technologies?: string[]
          p_video_url?: string
        }
        Returns: {
          id: string
          updated_at: string
        }[]
      }
      create_period: {
        Args: { p_ends_on: string; p_name: string; p_starts_on: string }
        Returns: string
      }
      create_selection: {
        Args: {
          p_description: string
          p_event_date: string
          p_id?: string
          p_title: string
        }
        Returns: {
          id: string
          updated_at: string
        }[]
      }
      create_team: {
        Args: { p_is_active?: boolean; p_name: string; p_period_ids?: string[] }
        Returns: {
          already_exists: boolean
          id: string
          is_active: boolean
          name: string
        }[]
      }
      delete_draft_product: {
        Args: { p_id: string; p_updated_at: string }
        Returns: string
      }
      delete_past_period_draft: {
        Args: { p_expected_updated_at: string; p_product_id: string }
        Returns: string
      }
      delete_period: {
        Args: { p_expected_updated_at: string; p_id: string }
        Returns: boolean
      }
      delete_team: { Args: { p_team_id: string }; Returns: boolean }
      end_selection_presentation: {
        Args: { p_selection_id: string; p_updated_at: string }
        Returns: string
      }
      fill_product_missing_info: {
        Args: {
          p_maturity?: string
          p_period_id?: string
          p_product_ids: string[]
          p_sprint_id?: number
          p_team_id?: string
        }
        Returns: {
          product_id: string
          result: string
          updated_at: string
        }[]
      }
      find_similar_products: {
        Args: { p_exclude_product_id?: string; p_name: string }
        Returns: {
          id: string
          name: string
          slug: string
          status: string
        }[]
      }
      generate_profile_short_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_selection_short_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_collection_access_stats: {
        Args: { p_collection_id: string; p_days?: number }
        Returns: {
          embed: number
          name: string
          opens: number
          page: number
          product_id: string
          qr: number
        }[]
      }
      get_contact_notification_recipient: {
        Args: { p_recipient_id: string; p_sender_email: string }
        Returns: {
          email: string
          name: string
          surname: string
        }[]
      }
      get_ownership_transfer_recipient: {
        Args: { p_product_id: string }
        Returns: {
          email: string
          user_id: string
        }[]
      }
      get_product_activity_log: {
        Args: { p_before_id?: number; p_limit?: number; p_product_id: string }
        Returns: {
          action: string
          actor_id: string
          actor_is_masked: boolean
          actor_name: string
          created_at: string
          details: Json
          id: number
          revision_id: string
        }[]
      }
      get_product_notification_recipients: {
        Args: { p_product_id: string }
        Returns: {
          email: string
          name: string
          surname: string
          user_id: string
        }[]
      }
      get_product_past_period: {
        Args: { p_product_id: string }
        Returns: {
          is_marked: boolean
          published_before_program: boolean
        }[]
      }
      get_public_collection_summary: {
        Args: { p_collection_id: string }
        Returns: {
          facet: string
          label: string
          product_count: number
        }[]
      }
      get_selection: {
        Args: { p_id: string }
        Returns: {
          description: string
          event_date: string
          id: string
          short_code: string
          status: string
          title: string
          updated_at: string
          updated_by_name: string
        }[]
      }
      get_selection_access_stats: {
        Args: { p_selection_id: string }
        Returns: {
          after_event: number
          before_event: number
          event_day: number
          name: string
          product_id: string
          qr: number
          selection_page: number
          short_link: number
          total: number
        }[]
      }
      get_selection_viewer: {
        Args: { p_selection_id: string }
        Returns: {
          current_product: Json
          event_date: string
          phase: string
          products: Json
          remaining_count: number
          selection_id: string
          title: string
          version: string
        }[]
      }
      image_path_product_id: { Args: { p_name: string }; Returns: string }
      is_collection_cover_path: { Args: { p_name: string }; Returns: boolean }
      is_core_participant: { Args: { p_user_id: string }; Returns: boolean }
      is_past_period_product: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      is_product_member: { Args: { p_product_id: string }; Returns: boolean }
      is_product_public: { Args: { p_product_id: string }; Returns: boolean }
      is_product_team_passive: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      is_program_managed_product: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      is_team_member: { Args: { p_team_id: string }; Returns: boolean }
      leave_product: { Args: { p_product_id: string }; Returns: undefined }
      list_active_participants: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          surname: string
        }[]
      }
      list_past_period_product_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      list_periods: {
        Args: Record<PropertyKey, never>
        Returns: {
          ends_on: string
          id: string
          is_current: boolean
          name: string
          product_count: number
          starts_on: string
          updated_at: string
        }[]
      }
      list_public_products: {
        Args: {
          p_categories?: string[]
          p_limit?: number
          p_maturities?: string[]
          p_offset?: number
          p_periods?: string[]
          p_platforms?: string[]
          p_query?: string
          p_sort?: string
          p_sources?: string[]
          p_sprints?: number[]
          p_technologies?: string[]
        }
        Returns: {
          category: string
          id: string
          maturity: string
          name: string
          platform: string
          platforms: string[]
          published_at: string
          slug: string
          summary: string
          updated_at: string
        }[]
      }
      list_selection_candidates: {
        Args: { p_limit?: number; p_offset?: number; p_q?: string }
        Returns: {
          cover_path: string
          id: string
          maturity: string
          name: string
          team_name: string
        }[]
      }
      list_selection_products: {
        Args: { p_id: string }
        Returns: {
          cover_path: string
          is_public: boolean
          maturity: string
          name: string
          note: string
          position: number
          product_id: string
          team_name: string
        }[]
      }
      list_selections: {
        Args: {
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_q?: string
          p_statuses?: string[]
          p_to?: string
        }
        Returns: {
          event_date: string
          id: string
          product_count: number
          status: string
          title: string
          unpublished_count: number
          updated_at: string
        }[]
      }
      list_transfer_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          surname: string
        }[]
      }
      lock_editable_product_content: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      lock_past_period_product_images: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      lock_product_team: {
        Args: { p_owner_only: boolean; p_product_id: string }
        Returns: string
      }
      lock_selection: {
        Args: { p_id: string; p_statuses: string[]; p_updated_at: string }
        Returns: boolean
      }
      next_team_slug: { Args: { p_name: string }; Returns: string }
      normalize_revision_sprint: {
        Args: { p_changes: Json; p_product_id: string; p_require: boolean }
        Returns: Json
      }
      normalize_team_name: { Args: { p_name: string }; Returns: string }
      period_for_date: { Args: { p_date: string }; Returns: string }
      period_name_key: { Args: { p_name: string }; Returns: string }
      product_review_return_status: {
        Args: {
          p_product_id: string
          p_published_at: string
          p_submitted_at: string
        }
        Returns: string
      }
      publish_past_period_product: {
        Args: { p_expected_updated_at: string; p_product_id: string }
        Returns: string
      }
      publish_product: {
        Args: {
          p_partner_approved: boolean
          p_product_id: string
          p_updated_at: string
        }
        Returns: string
      }
      publish_selection: {
        Args: { p_id: string; p_updated_at: string }
        Returns: string
      }
      record_collection_access: {
        Args: {
          p_channel?: string
          p_collection_id: string
          p_product_id?: string
        }
        Returns: boolean
      }
      record_link_check: {
        Args: {
          p_link_type: string
          p_product_id: string
          p_status: string
          p_url: string
        }
        Returns: string
      }
      record_product_view: {
        Args: { p_product_id: string }
        Returns: undefined
      }
      record_selection_access: {
        Args: {
          p_channel: string
          p_product_id: string
          p_selection_id: string
        }
        Returns: boolean
      }
      reject_product: {
        Args: {
          p_product_id: string
          p_reason: string
          p_rejected_fields: string[]
          p_updated_at: string
        }
        Returns: string
      }
      reject_product_revision: {
        Args: {
          p_reason: string
          p_rejected_fields: string[]
          p_revision_id: string
          p_updated_at: string
        }
        Returns: string
      }
      remove_guest_member: {
        Args: { p_guest_id: string; p_product_id: string }
        Returns: boolean
      }
      remove_product_member: {
        Args: { p_product_id: string; p_user_id: string }
        Returns: undefined
      }
      remove_selection_product: {
        Args: {
          p_product_id: string
          p_selection_id: string
          p_updated_at: string
        }
        Returns: string
      }
      remove_team_identity_content: {
        Args: { p_fields: string[]; p_reason?: string; p_team_id: string }
        Returns: boolean
      }
      reorder_guest_members: {
        Args: { p_ordered_ids: string[]; p_product_id: string }
        Returns: boolean
      }
      reorder_product_images: {
        Args: { p_ordered_ids: string[]; p_product_id: string }
        Returns: boolean
      }
      reorder_selection_products: {
        Args: {
          p_product_ids: string[]
          p_selection_id: string
          p_updated_at: string
        }
        Returns: string
      }
      resolve_selection_short_code: {
        Args: { p_code: string }
        Returns: {
          available: boolean
          kind: string
          product_slug: string
          selection_id: string
        }[]
      }
      revert_product_ownership_transfer: {
        Args: { p_expected_updated_at: string; p_product_id: string }
        Returns: string
      }
      revision_fields: { Args: Record<PropertyKey, never>; Returns: string[] }
      save_product_links: {
        Args: {
          p_links: Json
          p_product_id: string
          p_updated_at: string
          p_video_url: string
        }
        Returns: string
      }
      save_product_revision: {
        Args: {
          p_changes: Json
          p_product_id: string
          p_revision_updated_at: string
        }
        Returns: {
          revision_id: string
          updated_at: string
        }[]
      }
      search_normalize: { Args: { p_text: string }; Returns: string }
      send_contact_request: {
        Args: {
          p_message: string
          p_recipient_id: string
          p_sender_email: string
          p_sender_name: string
        }
        Returns: undefined
      }
      set_guest_member_visibility: {
        Args: { p_guest_id: string; p_product_id: string; p_show_name: boolean }
        Returns: boolean
      }
      set_product_editors_pick: {
        Args: { p_is_pick: boolean; p_product_id: string }
        Returns: boolean
      }
      set_product_maturity: {
        Args: { p_maturity: string; p_product_id: string; p_updated_at: string }
        Returns: string
      }
      set_product_past_period: {
        Args: {
          p_expected_mark: boolean
          p_is_past_period: boolean
          p_product_id: string
        }
        Returns: boolean
      }
      set_product_period: {
        Args: {
          p_expected_updated_at: string
          p_period_id: string
          p_product_id: string
        }
        Returns: string
      }
      set_selection_presentation_state: {
        Args: {
          p_phase: string
          p_product_id: string
          p_selection_id: string
          p_updated_at: string
        }
        Returns: string
      }
      set_selection_product_note: {
        Args: {
          p_note: string
          p_product_id: string
          p_selection_id: string
          p_updated_at: string
        }
        Returns: string
      }
      start_selection_presentation: {
        Args: { p_selection_id: string; p_updated_at: string }
        Returns: string
      }
      submit_product: {
        Args: { p_product_id: string; p_updated_at: string }
        Returns: string
      }
      submit_product_revision: {
        Args: { p_revision_id: string; p_updated_at: string }
        Returns: string
      }
      team_image_path_team_id: { Args: { p_name: string }; Returns: string }
      team_image_uploaded: {
        Args: { p_name: string; p_team_id: string }
        Returns: boolean
      }
      team_slug_base: { Args: { p_name: string }; Returns: string }
      touch_selection: {
        Args: { p_id: string; p_user: string }
        Returns: string
      }
      transfer_product_ownership: {
        Args: {
          p_expected_owner_id: string
          p_new_owner_id: string
          p_product_id: string
        }
        Returns: boolean
      }
      transition_selection: {
        Args: {
          p_action: string
          p_from: string[]
          p_id: string
          p_to: string
          p_updated_at: string
        }
        Returns: string
      }
      unarchive_product: {
        Args: { p_product_id: string; p_updated_at: string }
        Returns: string
      }
      unarchive_selection: {
        Args: { p_id: string; p_updated_at: string }
        Returns: string
      }
      unpublish_product: {
        Args: { p_product_id: string; p_reason: string; p_updated_at: string }
        Returns: string
      }
      update_draft_product: {
        Args: {
          p_category: string
          p_description: string
          p_id: string
          p_maturity: string
          p_name: string
          p_partner_id: string
          p_platform: string
          p_platforms?: string[]
          p_slug: string
          p_source: string
          p_sprint_id?: number
          p_summary: string
          p_support_email: string
          p_technologies?: string[]
          p_updated_at: string
        }
        Returns: string
      }
      update_member_role: {
        Args: {
          p_product_id: string
          p_project_role: string
          p_user_id: string
        }
        Returns: undefined
      }
      update_past_period_product: {
        Args: {
          p_category?: string
          p_description?: string
          p_expected_updated_at: string
          p_maturity?: string
          p_name: string
          p_partner_id?: string
          p_period_id?: string
          p_platform?: string
          p_product_id: string
          p_slug?: string
          p_source?: string
          p_sprint_id?: number
          p_summary?: string
          p_support_email?: string
          p_team_id?: string
          p_technologies?: string[]
          p_video_url?: string
        }
        Returns: string
      }
      update_period: {
        Args: {
          p_ends_on: string
          p_expected_updated_at: string
          p_id: string
          p_name: string
          p_starts_on: string
        }
        Returns: string
      }
      update_selection: {
        Args: {
          p_description: string
          p_event_date: string
          p_id: string
          p_title: string
          p_updated_at: string
        }
        Returns: string
      }
      update_team: {
        Args: {
          p_is_active: boolean
          p_name: string
          p_period_ids?: string[]
          p_team_id: string
        }
        Returns: {
          conflict_team_id: string
          conflict_team_name: string
          id: string
          is_active: boolean
          name: string
        }[]
      }
      update_team_identity: {
        Args: {
          p_cover_path: string
          p_expected_updated_at: string
          p_logo_path: string
          p_story: string
          p_team_id: string
        }
        Returns: string
      }
      upsert_guest_member: {
        Args: {
          p_full_name: string
          p_guest_id?: string
          p_product_id: string
          p_project_role?: string
        }
        Returns: {
          full_name: string
          id: string
          position: number
          project_role: string
          show_name_in_showcase: boolean
        }[]
      }
      withdraw_product_revision: {
        Args: { p_revision_id: string }
        Returns: boolean
      }
      withdraw_product_submission: {
        Args: { p_product_id: string; p_updated_at: string }
        Returns: string
      }
      write_product_links: {
        Args: { p_links: Json; p_product_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  ortak: {
    Tables: {
      apps: {
        Row: {
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          id: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          ends_at: string | null
          id: number
          iteration_id: number | null
          kind: string
          sprint_id: number | null
          starts_at: string
          title: string
        }
        ComputedFields: never
        Insert: {
          ends_at?: string | null
          id?: never
          iteration_id?: number | null
          kind: string
          sprint_id?: number | null
          starts_at: string
          title: string
        }
        Update: {
          ends_at?: string | null
          id?: never
          iteration_id?: number | null
          kind?: string
          sprint_id?: number | null
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_iteration_id_fkey"
            columns: ["iteration_id"]
            isOneToOne: false
            referencedRelation: "iterations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_sprint_id_fkey"
            columns: ["sprint_id"]
            isOneToOne: false
            referencedRelation: "sprints"
            referencedColumns: ["id"]
          },
        ]
      }
      iterations: {
        Row: {
          ends_on: string
          id: number
          name: string
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          ends_on: string
          id?: never
          name: string
          starts_on: string
        }
        Update: {
          ends_on?: string
          id?: never
          name?: string
          starts_on?: string
        }
        Relationships: []
      }
      permissions: {
        Row: {
          action: string
          app_id: string
          id: number
          resource: string
        }
        ComputedFields: never
        Insert: {
          action: string
          app_id: string
          id?: never
          resource: string
        }
        Update: {
          action?: string
          app_id?: string
          id?: never
          resource?: string
        }
        Relationships: [
          {
            foreignKeyName: "permissions_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: false
            referencedRelation: "apps"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: number
          role_id: number
        }
        ComputedFields: never
        Insert: {
          permission_id: number
          role_id: number
        }
        Update: {
          permission_id?: number
          role_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          app_id: string
          id: number
          key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          app_id: string
          id?: never
          key: string
          name: string
        }
        Update: {
          app_id?: string
          id?: never
          key?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: false
            referencedRelation: "apps"
            referencedColumns: ["id"]
          },
        ]
      }
      sprints: {
        Row: {
          clickup_list_id: number | null
          ends_on: string
          id: number
          iteration_id: number
          name: string
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          clickup_list_id?: number | null
          ends_on: string
          id?: never
          iteration_id: number
          name: string
          starts_on: string
        }
        Update: {
          clickup_list_id?: number | null
          ends_on?: string
          id?: never
          iteration_id?: number
          name?: string
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "sprints_iteration_id_fkey"
            columns: ["iteration_id"]
            isOneToOne: false
            referencedRelation: "iterations"
            referencedColumns: ["id"]
          },
        ]
      }
      squad_members: {
        Row: {
          joined_on: string
          left_on: string | null
          member_role: string
          squad_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_on?: string
          left_on?: string | null
          member_role: string
          squad_id: number
          user_id: string
        }
        Update: {
          joined_on?: string
          left_on?: string | null
          member_role?: string
          squad_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "squad_members_squad_id_fkey"
            columns: ["squad_id"]
            isOneToOne: false
            referencedRelation: "squads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "squad_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      squads: {
        Row: {
          app_id: string | null
          id: number
          key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          app_id?: string | null
          id?: never
          key: string
          name: string
        }
        Update: {
          app_id?: string | null
          id?: never
          key?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "squads_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: true
            referencedRelation: "apps"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          expires_at: string | null
          granted_at: string
          granted_by: string | null
          role_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          granted_at?: string
          granted_by?: string | null
          role_id: number
          user_id: string
        }
        Update: {
          expires_at?: string | null
          granted_at?: string
          granted_by?: string | null
          role_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          is_active: boolean
          is_active_changed_at: string | null
          name: string
          surname: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          id: string
          is_active?: boolean
          is_active_changed_at?: string | null
          name: string
          surname: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          is_active_changed_at?: string | null
          name?: string
          surname?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_delete_avatar: { Args: { p_name: string }; Returns: boolean }
      can_upload_avatar: { Args: { p_name: string }; Returns: boolean }
      current_user_is_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_permission: {
        Args: { p_action: string; p_app: string; p_resource: string }
        Returns: boolean
      }
      is_mentor_of: { Args: { p_user: string }; Returns: boolean }
      set_user_active: {
        Args: { p_active: boolean; p_user_id: string }
        Returns: {
          is_active: boolean
          is_active_changed_at: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  marketplace: {
    Enums: {},
  },
  ortak: {
    Enums: {},
  },
} as const
