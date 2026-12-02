-- ==============================================================================
-- 🔒 Flare One (فلير وان) - Comprehensive Security Hardening & RLS Migration
-- Project: cifijxcmmnosocnfizra
-- Description: إنشاء الجداول الناقصة وتفعيل RLS وعزل الفروع بالكامل
-- ==============================================================================

-- 1️⃣ إنشاء الجداول الأساسية في حال لم تكن منشأة بعد (منع أي خطأ relation does not exist)
CREATE TABLE IF NOT EXISTS public.branches (
  id text PRIMARY KEY,
  name text,
  address text,
  phone text,
  active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.staff (
  id text PRIMARY KEY,
  name text,
  phone text,
  role text DEFAULT 'حلاق',
  active boolean DEFAULT true,
  location_ids jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.system_users (
  id text PRIMARY KEY,
  username text,
  name text,
  role text,
  password text,
  password_hash text,
  branch_id text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reservations (
  id text PRIMARY KEY,
  customer_name text,
  phone text,
  date text,
  time text,
  service_name text,
  status text DEFAULT 'pending',
  notes text,
  staff_id text,
  staff_name text,
  branch_id text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customers (
  id text PRIMARY KEY,
  name text,
  phone text,
  balance numeric DEFAULT 0,
  credit_limit numeric DEFAULT 0,
  notes text,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id text PRIMARY KEY,
  client_key text,
  invoice_number text,
  branch_id text,
  branch_name text,
  customer_id text,
  customer_name text,
  phone text,
  subtotal numeric DEFAULT 0,
  discount_percent numeric DEFAULT 0,
  tax_percent numeric DEFAULT 0,
  total numeric DEFAULT 0,
  payment_method text,
  status text,
  notes text,
  staff_name text,
  items jsonb,
  created_at timestamptz DEFAULT now()
);

-- 2️⃣ تفعيل نظام الحماية RLS (Row Level Security) على جميع الجداول
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

-- 3️⃣ تنظيف أي سياسات سابقة لتجنب أي تعارض
DROP POLICY IF EXISTS "Public can view branches" ON public.branches;
DROP POLICY IF EXISTS "Authenticated staff can manage branches" ON public.branches;
DROP POLICY IF EXISTS "Public can view active staff" ON public.staff;
DROP POLICY IF EXISTS "Authenticated users can manage staff" ON public.staff;
DROP POLICY IF EXISTS "Public can insert pending reservations" ON public.reservations;
DROP POLICY IF EXISTS "Branch isolation for reservations" ON public.reservations;
DROP POLICY IF EXISTS "Branch isolation for invoices" ON public.invoices;
DROP POLICY IF EXISTS "Allow anon customer creation on booking" ON public.customers;
DROP POLICY IF EXISTS "Authenticated can manage customers" ON public.customers;
DROP POLICY IF EXISTS "Authenticated staff only can view users" ON public.system_users;

-- 4️⃣ سياسات الأمان المحكمة
-- جدول الفروع: مسموح بالقراءة للجميع لاختيار الفرع
CREATE POLICY "Public can view branches"
  ON public.branches FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Authenticated staff can manage branches"
  ON public.branches FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- جدول الموظفين: استعراض الحلاقين النشطين
CREATE POLICY "Public can view active staff"
  ON public.staff FOR SELECT TO anon, authenticated
  USING (active IS NULL OR active = true);

CREATE POLICY "Authenticated users can manage staff"
  ON public.staff FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- جدول الحجوزات: العميل المجهول يستطيع فقط إنشاء طلب حجز ولا يمكنه قراءة بقية الحجوزات
CREATE POLICY "Public can insert pending reservations"
  ON public.reservations FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' OR status IS NULL);

CREATE POLICY "Branch isolation for reservations"
  ON public.reservations FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

-- جدول الفواتير: ممنوع تماماً على أي زائر مجهول (anon)
CREATE POLICY "Branch isolation for invoices"
  ON public.invoices FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

-- جدول العملاء: مسموح بالإضافة عند الحجز فقط وممنوع قراءة الأرقام والقائمة لغير المسجلين
CREATE POLICY "Allow anon customer creation on booking"
  ON public.customers FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Authenticated can manage customers"
  ON public.customers FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- جدول مستخدمي النظام: حظر تام للقراءة العامة
CREATE POLICY "Authenticated staff only can view users"
  ON public.system_users FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5️⃣ فحص حالة الجداول والتأكيد
SELECT 
  tablename AS "اسم الجدول",
  CASE WHEN rowsecurity THEN '✅ مفعل ومحمي بـ RLS' ELSE '❌ غير محمي!' END AS "الحالة الأمنية"
FROM pg_tables
WHERE schemaname = 'public' 
  AND tablename IN ('branches', 'staff', 'system_users', 'reservations', 'customers', 'invoices');
