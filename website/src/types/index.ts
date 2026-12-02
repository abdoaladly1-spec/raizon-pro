export type UserRole = 'admin' | 'manager' | 'developer' | 'customer';

export interface User {
  id: string;
  name: string;
  username: string;
  phone?: string;
  role: UserRole;
  customer_code?: string;
  customer_id?: string;
}

export interface SignedSession {
  user: User;
  issuedAt: number;
  expiresAt: number;
  sig: string;
}

export interface InvoiceLineItem {
  id?: string;
  name?: string;
  name_ar?: string;
  nameAr?: string;
  price?: number;
  quantity?: number;
  type?: 'service' | 'product';
  category?: string;
}

export interface Invoice {
  id: string;
  invoice_number?: string | number;
  customer_id?: string;
  customer_name?: string;
  customer_phone?: string;
  phone?: string;
  total?: number;
  amount?: number;
  grand_total?: number;
  subtotal?: number;
  discount?: number;
  tax?: number;
  payment_method?: string;
  staff_name?: string;
  barber_name?: string;
  created_by?: string;
  branch_id?: string | number;
  location_id?: string | number;
  branch_name?: string;
  device_name?: string;
  items?: InvoiceLineItem[] | string;
  created_at?: string;
  date?: string;
  updated_at?: string;
}

export interface InventoryItem {
  id: string;
  name_ar?: string;
  name?: string;
  name_en?: string;
  price: number;
  cost?: number;
  purchase_price?: number;
  quantity?: number;
  stock?: number;
  min_stock?: number;
  alert_threshold?: number;
  track_stock?: boolean;
  type?: 'service' | 'product';
  category?: string;
  barcode?: string;
  sku?: string;
  branch_id?: string | number;
  branch_name?: string;
}

export interface Branch {
  id: string;
  name: string;
  salonName?: string;
  address: string;
  hours: string;
  phone?: string;
  active?: boolean;
}

export interface SalonProfile {
  salonName: string;
  branchName: string;
  branchLocation: string;
  phone: string;
  hours: string;
  source: 'local_pos' | 'database' | 'cache' | 'default';
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  rating: string;
  reviewsCount: string;
  avatarIcon?: string;
  branchIds: string[];
}

export interface ServiceItem {
  id: string;
  name: string;
  duration: number;
  price: number;
  category: string;
}

export interface SalonBookingSettings {
  workingHours: {
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
  };
  weeklyOffDays: number[];
  holidays: Array<{ date: string; title?: string }>;
  staffLeaves: Array<{ staffId: string; startDate: string; endDate?: string; reason?: string }>;
}

export interface PromoItem {
  id: string;
  kind: 'offer' | 'announcement';
  title: string;
  body: string;
  badge?: string;
  imageUrl?: string;
  active: boolean;
  expiresAt?: string;
  createdAt: string;
  createdBy?: string;
}

export interface Reservation {
  id: string;
  booking_code?: string;
  customer_id?: string;
  customer_name: string;
  phone: string;
  date: string;
  time: string;
  service_name?: string;
  services_list?: Array<{ id: string; name: string; price: number; duration: number }>;
  total_price?: number;
  duration_minutes?: number;
  staff_id?: string;
  staffId?: string;
  staff_name?: string;
  staffName?: string;
  branch_id?: string;
  branch_name?: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled';
  notes?: string | null;
  decision_reason?: string | null;
  decided_at?: string | null;
  decided_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  type: 'sales' | 'stock' | 'system' | 'booking';
  time: string;
  read: boolean;
  phone?: string | null;
  role?: 'manager' | 'customer';
}

export type NavTab = 'dashboard' | 'invoices' | 'stock' | 'notifications' | 'booking' | 'system' | 'reservations';
export type ErrorPageMode = 'none' | '403' | '404';
export type ThemeMode = 'dark' | 'light';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}
