export type Language = 'ar' | 'en';
export type OrderType = 'dine-in' | 'takeaway' | 'delivery';

export interface MenuCategory {
  id: string;
  name: string;
  name_en: string;
  description?: string;
  description_en?: string;
  image_url?: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  name_en: string;
  description?: string;
  description_en?: string;
  price: number;
  image_url?: string;
  is_available: boolean;
  is_popular: boolean;
  prep_time_minutes?: number;
  calories?: number;
  allergens?: string[];
  display_order: number;
  created_at: string;
  updated_at: string;
  category?: MenuCategory;
}

export interface CartItem {
  item: MenuItem;
  quantity: number;
  notes?: string;
}

export interface CustomerInfo {
  name: string;
  phone: string;
  address?: string;
  table_number?: number;
  order_type: OrderType;
}

export interface Order {
  id: string;
  customer: CustomerInfo;
  items: CartItem[];
  subtotal: number;
  tax: number;
  delivery_fee: number;
  total: number;
  status: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled';
  whatsapp_sent: boolean;
  created_at: string;
  updated_at: string;
}

export interface RestaurantSettings {
  id: string;
  name: string;
  name_en: string;
  phone: string;
  whatsapp_number: string;
  address: string;
  address_en: string;
  tax_rate: number;
  delivery_fee: number;
  min_order_for_free_delivery: number;
  currency: string;
  currency_symbol: string;
  opening_time: string;
  closing_time: string;
  is_open: boolean;
  logo_url?: string;
  primary_color: string;
  secondary_color: string;
  // Dark mode colors
  dark_primary_color?: string;
  dark_secondary_color?: string;
  dark_background_color?: string;
  dark_surface_color?: string;
  dark_text_color?: string;
  dark_text_secondary_color?: string;
}

export interface CookieData {
  customer?: CustomerInfo;
  cart?: CartItem[];
  language?: Language;
  last_visit?: string;
}