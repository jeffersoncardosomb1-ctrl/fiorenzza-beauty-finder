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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      ai_processing_jobs: {
        Row: {
          created_at: string
          created_by: string | null
          error_message: string | null
          finished_at: string | null
          id: string
          input: NonNullable<Json>
          model: string
          output: Json | null
          product_id: string | null
          provider: string
          status: Database["public"]["Enums"]["ai_job_status"]
          type: Database["public"]["Enums"]["ai_job_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          input?: NonNullable<Json>
          model?: string
          output?: Json | null
          product_id?: string | null
          provider?: string
          status?: Database["public"]["Enums"]["ai_job_status"]
          type: Database["public"]["Enums"]["ai_job_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          input?: NonNullable<Json>
          model?: string
          output?: Json | null
          product_id?: string | null
          provider?: string
          status?: Database["public"]["Enums"]["ai_job_status"]
          type?: Database["public"]["Enums"]["ai_job_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_processing_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_processing_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_processing_jobs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_processing_jobs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_processing_jobs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          changes: NonNullable<Json>
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          label?: string | null
          updated_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      banners: {
        Row: {
          created_at: string
          desktop_path: string
          ends_at: string | null
          id: string
          is_active: boolean
          link_url: string | null
          mobile_path: string | null
          sort_order: number
          starts_at: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desktop_path: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          link_url?: string | null
          mobile_path?: string | null
          sort_order?: number
          starts_at?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          desktop_path?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          link_url?: string | null
          mobile_path?: string | null
          sort_order?: number
          starts_at?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      brands: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          attribute_set: string
          created_at: string
          deleted_at: string | null
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attribute_set?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          attribute_set?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      initial_admin_setup: {
        Row: {
          claimed_at: string | null
          claimed_user_id: string | null
          email: string
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          claimed_user_id?: string | null
          email: string
          singleton?: boolean
        }
        Update: {
          claimed_at?: string | null
          claimed_user_id?: string | null
          email?: string
          singleton?: boolean
        }
        Relationships: []
      }
      product_images: {
        Row: {
          alt: string
          created_at: string
          id: string
          is_enhanced: boolean
          is_primary: boolean
          kind: Database["public"]["Enums"]["image_kind"]
          original_path: string
          product_id: string
          public_path: string | null
          sort_order: number
          thumb_path: string | null
          updated_at: string
          vertical_path: string | null
          work_path: string
        }
        ComputedFields: never
        Insert: {
          alt?: string
          created_at?: string
          id?: string
          is_enhanced?: boolean
          is_primary?: boolean
          kind?: Database["public"]["Enums"]["image_kind"]
          original_path: string
          product_id: string
          public_path?: string | null
          sort_order?: number
          thumb_path?: string | null
          updated_at?: string
          vertical_path?: string | null
          work_path: string
        }
        Update: {
          alt?: string
          created_at?: string
          id?: string
          is_enhanced?: boolean
          is_primary?: boolean
          kind?: Database["public"]["Enums"]["image_kind"]
          original_path?: string
          product_id?: string
          public_path?: string | null
          sort_order?: number
          thumb_path?: string | null
          updated_at?: string
          vertical_path?: string | null
          work_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_views: {
        Row: {
          created_at: string
          id: string
          product_id: string
          session_id: string
          updated_at: string
          viewed_on: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          session_id: string
          updated_at?: string
          viewed_on?: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          session_id?: string
          updated_at?: string
          viewed_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          ai_confidence: number | null
          ai_metadata: NonNullable<Json>
          attributes: NonNullable<Json>
          audience: string | null
          barcode: string | null
          benefits: string[]
          brand_id: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string
          external_ref: string | null
          features: string[]
          id: string
          internal_code: string
          is_available: boolean
          is_featured: boolean
          is_new: boolean
          keywords: string[]
          name: string
          price: number | null
          promo_ends_at: string | null
          promo_price: number | null
          published_at: string | null
          review_fields: string[]
          short_description: string
          size_unit: string | null
          size_value: number | null
          slug: string
          status: Database["public"]["Enums"]["product_status"]
          subcategory_id: string | null
          updated_at: string
          usage_instructions: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: number | null
          ai_metadata?: NonNullable<Json>
          attributes?: NonNullable<Json>
          audience?: string | null
          barcode?: string | null
          benefits?: string[]
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          external_ref?: string | null
          features?: string[]
          id?: string
          internal_code?: string
          is_available?: boolean
          is_featured?: boolean
          is_new?: boolean
          keywords?: string[]
          name: string
          price?: number | null
          promo_ends_at?: string | null
          promo_price?: number | null
          published_at?: string | null
          review_fields?: string[]
          short_description?: string
          size_unit?: string | null
          size_value?: number | null
          slug: string
          status?: Database["public"]["Enums"]["product_status"]
          subcategory_id?: string | null
          updated_at?: string
          usage_instructions?: string
          view_count?: number
        }
        Update: {
          ai_confidence?: number | null
          ai_metadata?: NonNullable<Json>
          attributes?: NonNullable<Json>
          audience?: string | null
          barcode?: string | null
          benefits?: string[]
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          external_ref?: string | null
          features?: string[]
          id?: string
          internal_code?: string
          is_available?: boolean
          is_featured?: boolean
          is_new?: boolean
          keywords?: string[]
          name?: string
          price?: number | null
          promo_ends_at?: string | null
          promo_price?: number | null
          published_at?: string | null
          review_fields?: string[]
          short_description?: string
          size_unit?: string | null
          size_value?: number | null
          slug?: string
          status?: Database["public"]["Enums"]["product_status"]
          subcategory_id?: string | null
          updated_at?: string
          usage_instructions?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          permissions: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          full_name?: string
          id: string
          is_active?: boolean
          permissions?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          permissions?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      promotion_products: {
        Row: {
          created_at: string
          id: string
          product_id: string
          promo_price: number
          promotion_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          promo_price: number
          promotion_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          promo_price?: number
          promotion_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotion_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_products_promotion_id_fkey"
            columns: ["promotion_id"]
            isOneToOne: false
            referencedRelation: "promotions"
            referencedColumns: ["id"]
          },
        ]
      }
      promotions: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          name: string
          starts_at: string
          status: Database["public"]["Enums"]["promotion_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          name: string
          starts_at?: string
          status?: Database["public"]["Enums"]["promotion_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          name?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["promotion_status"]
          updated_at?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          address: string | null
          ai_daily_limit: number
          ai_hourly_limit_per_user: number
          colors: NonNullable<Json>
          created_at: string
          favicon_path: string | null
          id: string
          instagram: string | null
          logo_path: string | null
          opening_hours: string | null
          phone: string | null
          show_prices: boolean
          show_unavailable: boolean
          singleton: boolean
          store_name: string
          tagline: string
          updated_at: string
          whatsapp: string | null
          whatsapp_message: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          ai_daily_limit?: number
          ai_hourly_limit_per_user?: number
          colors?: NonNullable<Json>
          created_at?: string
          favicon_path?: string | null
          id?: string
          instagram?: string | null
          logo_path?: string | null
          opening_hours?: string | null
          phone?: string | null
          show_prices?: boolean
          show_unavailable?: boolean
          singleton?: boolean
          store_name?: string
          tagline?: string
          updated_at?: string
          whatsapp?: string | null
          whatsapp_message?: string
        }
        Update: {
          address?: string | null
          ai_daily_limit?: number
          ai_hourly_limit_per_user?: number
          colors?: NonNullable<Json>
          created_at?: string
          favicon_path?: string | null
          id?: string
          instagram?: string | null
          logo_path?: string | null
          opening_hours?: string | null
          phone?: string | null
          show_prices?: boolean
          show_unavailable?: boolean
          singleton?: boolean
          store_name?: string
          tagline?: string
          updated_at?: string
          whatsapp?: string | null
          whatsapp_message?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      admin_products: {
        Row: {
          ai_confidence: number | null
          ai_metadata: Json | null
          attributes: Json | null
          audience: string | null
          barcode: string | null
          benefits: string[] | null
          brand_id: string | null
          brand_name: string | null
          category_id: string | null
          category_name: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          effective_price: number | null
          external_ref: string | null
          features: string[] | null
          id: string | null
          image_path: string | null
          internal_code: string | null
          is_available: boolean | null
          is_featured: boolean | null
          is_new: boolean | null
          keywords: string[] | null
          name: string | null
          price: number | null
          promo_ends_at: string | null
          promo_price: number | null
          published_at: string | null
          review_fields: string[] | null
          sale_price: number | null
          search_doc: string | null
          short_description: string | null
          size_unit: string | null
          size_value: number | null
          slug: string | null
          status: Database["public"]["Enums"]["product_status"] | null
          subcategory_id: string | null
          subcategory_name: string | null
          thumb_path: string | null
          updated_at: string | null
          usage_instructions: string | null
          view_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_products: {
        Row: {
          attribute_set: string | null
          attributes: Json | null
          audience: string | null
          benefits: string[] | null
          brand_id: string | null
          brand_name: string | null
          brand_slug: string | null
          category_id: string | null
          category_name: string | null
          category_slug: string | null
          description: string | null
          effective_price: number | null
          features: string[] | null
          id: string | null
          image_path: string | null
          is_available: boolean | null
          is_featured: boolean | null
          is_new: boolean | null
          name: string | null
          price: number | null
          published_at: string | null
          sale_ends_at: string | null
          sale_price: number | null
          search_doc: string | null
          short_description: string | null
          size_unit: string | null
          size_value: number | null
          slug: string | null
          subcategory_id: string | null
          subcategory_name: string | null
          subcategory_slug: string | null
          thumb_path: string | null
          updated_at: string | null
          usage_instructions: string | null
          view_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_profiles: {
        Row: {
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string | null
          is_active: boolean | null
          permissions: string[] | null
          role: Database["public"]["Enums"]["app_role"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      can_edit_product: { Args: { p_product_id: string }; Returns: boolean }
      can_edit_product_file: { Args: { p_path: string }; Returns: boolean }
      dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      ensure_brand: { Args: { p_name: string }; Returns: string }
      find_duplicate_products: {
        Args: {
          p_barcode: string
          p_brand_id: string
          p_exclude: string
          p_name: string
          p_size_unit: string
          p_size_value: number
        }
        Returns: {
          id: string
          internal_code: string
          name: string
          reason: string
          status: Database["public"]["Enums"]["product_status"]
        }[]
      }
      finish_ai_job: {
        Args: { p_error: string; p_id: string; p_ok: boolean; p_output: Json }
        Returns: undefined
      }
      has_permission: { Args: { p_permission: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      normalize_text: { Args: { t: string }; Returns: string }
      product_pricing: {
        Args: { p_product_id: string }
        Returns: {
          price: number
          sale_ends_at: string
          sale_price: number
        }[]
      }
      register_product_view: {
        Args: { p_product_id: string; p_session_id: string }
        Returns: undefined
      }
      save_promotion: {
        Args: {
          p_ends_at: string
          p_id: string
          p_items: Json
          p_name: string
          p_starts_at: string
          p_status: Database["public"]["Enums"]["promotion_status"]
        }
        Returns: string
      }
      set_primary_image: { Args: { p_image_id: string }; Returns: undefined }
      set_staff_access: {
        Args: {
          p_full_name?: string
          p_id: string
          p_is_active?: boolean
          p_permissions?: string[]
          p_role?: Database["public"]["Enums"]["app_role"]
        }
        Returns: undefined
      }
      shows_unavailable: { Args: Record<PropertyKey, never>; Returns: boolean }
      slugify: { Args: { t: string }; Returns: string }
      start_ai_job: {
        Args: {
          p_input: Json
          p_model: string
          p_product_id: string
          p_provider: string
          p_type: Database["public"]["Enums"]["ai_job_type"]
        }
        Returns: string
      }
      unique_slug: {
        Args: { p_base: string; p_id: string; p_table: string }
        Returns: string
      }
    }
    Enums: {
      ai_job_status: "processing" | "succeeded" | "failed"
      ai_job_type: "analyze_product" | "enhance_image" | "generate_description"
      app_role: "admin" | "operator"
      image_kind: "front" | "back" | "barcode" | "other"
      product_status: "draft" | "pending_review" | "published" | "archived"
      promotion_status: "draft" | "active" | "paused"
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
  public: {
    Enums: {
      ai_job_status: ["processing", "succeeded", "failed"],
      ai_job_type: ["analyze_product", "enhance_image", "generate_description"],
      app_role: ["admin", "operator"],
      image_kind: ["front", "back", "barcode", "other"],
      product_status: ["draft", "pending_review", "published", "archived"],
      promotion_status: ["draft", "active", "paused"],
    },
  },
} as const
