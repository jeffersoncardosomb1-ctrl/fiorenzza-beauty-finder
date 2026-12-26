export type ProductStatus = "draft" | "pending_review" | "published" | "archived";
export type AttributeSet = "perfume" | "makeup" | "skincare" | "hair" | "body" | "generic";
export type SizeUnit = "ml" | "L" | "g" | "kg" | "mg" | "un";
export type Permission = "publish" | "catalog" | "marketing";
export type ImageKind = "front" | "back" | "barcode" | "other";
export type Attributes = Record<string, string>;

export interface Category {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  attribute_set: AttributeSet;
  sort_order: number;
  is_active: boolean;
  deleted_at: string | null;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
}

export interface StoreColors {
  ivory: string;
  beige: string;
  gold: string;
  black: string;
  white: string;
}

export interface StoreSettings {
  id: string;
  store_name: string;
  tagline: string;
  logo_path: string | null;
  favicon_path: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  address: string | null;
  opening_hours: string | null;
  colors: StoreColors;
  whatsapp_message: string;
  show_prices: boolean;
  show_unavailable: boolean;
}

export interface AdminSettings extends StoreSettings {
  ai_hourly_limit_per_user: number;
  ai_daily_limit: number;
}

/** Linha da visão pública catalog_products. */
export interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  description: string;
  size_value: number | null;
  size_unit: SizeUnit | null;
  audience: string | null;
  features: string[];
  benefits: string[];
  usage_instructions: string;
  attributes: Attributes;
  is_available: boolean;
  is_featured: boolean;
  is_new: boolean;
  view_count: number;
  published_at: string;
  updated_at: string;
  brand_id: string | null;
  brand_name: string | null;
  brand_slug: string | null;
  category_id: string | null;
  category_name: string | null;
  category_slug: string | null;
  attribute_set: AttributeSet | null;
  subcategory_id: string | null;
  subcategory_name: string | null;
  subcategory_slug: string | null;
  price: number | null;
  sale_price: number | null;
  effective_price: number | null;
  sale_ends_at: string | null;
  image_path: string | null;
  thumb_path: string | null;
}

export interface PublicImage {
  id: string;
  public_path: string;
  thumb_path: string | null;
  alt: string;
}

export interface AiMetadata {
  suggested_brand?: string | null;
  suggested_category?: string | null;
  suggested_subcategory?: string | null;
  notes?: string | null;
  analyzed_at?: string;
}

export interface Product {
  id: string;
  internal_code: string;
  barcode: string | null;
  name: string;
  slug: string;
  brand_id: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  short_description: string;
  description: string;
  size_value: number | null;
  size_unit: SizeUnit | null;
  audience: string | null;
  features: string[];
  benefits: string[];
  usage_instructions: string;
  keywords: string[];
  attributes: Attributes;
  price: number | null;
  promo_price: number | null;
  promo_ends_at: string | null;
  is_available: boolean;
  is_featured: boolean;
  is_new: boolean;
  status: ProductStatus;
  published_at: string | null;
  view_count: number;
  ai_confidence: number | null;
  review_fields: string[];
  ai_metadata: AiMetadata;
  created_at: string;
  updated_at: string;
}

/** Linha da visão admin_products. */
export interface AdminProduct extends Product {
  brand_name: string | null;
  category_name: string | null;
  subcategory_name: string | null;
  sale_price: number | null;
  effective_price: number | null;
  image_path: string | null;
  thumb_path: string | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  kind: ImageKind;
  original_path: string;
  work_path: string;
  public_path: string | null;
  thumb_path: string | null;
  vertical_path: string | null;
  is_enhanced: boolean;
  alt: string;
  is_primary: boolean;
  sort_order: number;
}

export interface Promotion {
  id: string;
  name: string;
  starts_at: string;
  ends_at: string;
  status: "draft" | "active" | "paused";
  promotion_products: { product_id: string; promo_price: number }[];
}

export interface Banner {
  id: string;
  title: string | null;
  desktop_path: string;
  mobile_path: string | null;
  link_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: "admin" | "operator";
  is_active: boolean;
  permissions: Permission[];
  created_at: string;
}
