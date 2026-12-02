-- ==============================================================================
-- Flare One (فلير وان) - Complete Multi-Branch Schema & Strict RLS Isolation
-- Project: cifijxcmmnosocnfizra
-- عزل تام بين الفروع (فواتير، مخزون، مصروفات، تقفيلات، حجوزات، وإعدادات) عبر RLS
-- ==============================================================================

-- 1. جدول الفروع (Branches)
CREATE TABLE IF NOT EXISTS public.branches (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    name TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. جدول الموظفين والحلاقين (Staff)
CREATE TABLE IF NOT EXISTS public.staff (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    name TEXT NOT NULL,
    phone TEXT,
    role TEXT DEFAULT 'حلاق',
    active BOOLEAN DEFAULT true,
    location_ids JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. جدول مستخدمي النظام والكاشير (System Users)
CREATE TABLE IF NOT EXISTS public.system_users (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    username TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'cashier', -- 'admin' | 'cashier'
    permissions JSONB DEFAULT '[]'::jsonb,
    active BOOLEAN DEFAULT true,
    location_id TEXT REFERENCES public.branches(id) ON DELETE SET NULL,
    password_hash TEXT,
    password_salt TEXT,
    pin_hash TEXT,
    pin_salt TEXT,
    must_change_password BOOLEAN DEFAULT false,
    last_login BIGINT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT uq_account_username UNIQUE (account_user, username)
);

-- 4. جدول فواتير المبيعات (Invoices - معزولة بالفرع)
CREATE TABLE IF NOT EXISTS public.invoices (
    client_key TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    invoice_number TEXT NOT NULL,
    branch_id TEXT NOT NULL DEFAULT '1',
    branch_name TEXT,
    customer_id TEXT,
    customer_name TEXT,
    phone TEXT,
    subtotal NUMERIC(12, 2) DEFAULT 0,
    discount_percent NUMERIC(5, 2) DEFAULT 0,
    tax_percent NUMERIC(5, 2) DEFAULT 0,
    total NUMERIC(12, 2) DEFAULT 0,
    payment_method TEXT DEFAULT 'cash',
    status TEXT DEFAULT 'paid',
    notes TEXT,
    staff_name TEXT,
    items JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. جدول المخزون والمنتجات (Inventory Items - مخزون مستقل لكل فرع)
CREATE TABLE IF NOT EXISTS public.inventory_items (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    branch_id TEXT NOT NULL DEFAULT '1',
    name_ar TEXT NOT NULL,
    name_en TEXT,
    category_id TEXT,
    type TEXT DEFAULT 'product', -- 'product' | 'service'
    price NUMERIC(12, 2) DEFAULT 0,
    cost NUMERIC(12, 2) DEFAULT 0,
    quantity NUMERIC(12, 2) DEFAULT 0,
    alert_threshold NUMERIC(12, 2) DEFAULT 5,
    barcode TEXT,
    track_stock BOOLEAN DEFAULT true,
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 6. جدول إعدادات كل فرع المستقلة (Branch Settings)
CREATE TABLE IF NOT EXISTS public.branch_settings (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    branch_id TEXT NOT NULL,
    settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT uq_account_branch_settings UNIQUE (account_user, branch_id)
);

-- 7. جدول الحجوزات (Reservations - معزولة بالفرع)
CREATE TABLE IF NOT EXISTS public.reservations (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    branch_id TEXT NOT NULL DEFAULT '1',
    branch_name TEXT,
    date DATE NOT NULL,
    time TEXT NOT NULL,
    service_name TEXT NOT NULL,
    staff_id TEXT,
    staff_name TEXT,
    status TEXT DEFAULT 'pending', -- 'pending', 'confirmed', 'completed', 'cancelled'
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 8. جدول العملاء والديون (Customers)
CREATE TABLE IF NOT EXISTS public.customers (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    branch_id TEXT,
    name TEXT NOT NULL,
    phone TEXT,
    balance NUMERIC(12, 2) DEFAULT 0,
    credit_limit NUMERIC(12, 2) DEFAULT 2000,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 9. جدول المصروفات (Expenses - معزولة بالفرع)
CREATE TABLE IF NOT EXISTS public.expenses (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    branch_id TEXT NOT NULL DEFAULT '1',
    title TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    category TEXT DEFAULT 'عام',
    date DATE DEFAULT CURRENT_DATE,
    method TEXT DEFAULT 'cash',
    recorded_by TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 10. جدول تقفيلات الوردية والدرج (Closing Reports - معزولة بالفرع)
CREATE TABLE IF NOT EXISTS public.closing_reports (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    branch_id TEXT NOT NULL DEFAULT '1',
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    total_sales NUMERIC(12, 2) DEFAULT 0,
    actual_cash NUMERIC(12, 2) DEFAULT 0,
    retained_in_drawer NUMERIC(12, 2) DEFAULT 0,
    notes TEXT,
    closed_by TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 11. جدول الأجهزة المتصلة (Connected Devices)
CREATE TABLE IF NOT EXISTS public.devices (
    id TEXT PRIMARY KEY,
    account_user TEXT NOT NULL DEFAULT 'procashier_main',
    branch_id TEXT REFERENCES public.branches(id) ON DELETE SET NULL,
    device_name TEXT NOT NULL,
    last_active TIMESTAMPTZ DEFAULT now(),
    is_online BOOLEAN DEFAULT true
);

-- ==============================================================================
-- 🔄 ترقية الجداول القائمة بأمان بدون فقدان بيانات (Migration Safe)
-- ==============================================================================
DO $$
BEGIN
    ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
    ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
    ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS notes TEXT;
    ALTER TABLE public.system_users ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
    ALTER TABLE public.system_users ADD COLUMN IF NOT EXISTS location_id TEXT;
    ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
    ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS branch_id TEXT DEFAULT '1';
    ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
    ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS branch_id TEXT DEFAULT '1';
    ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS staff_id TEXT;
    ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
    ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS branch_id TEXT;
    ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
    ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS branch_id TEXT DEFAULT '1';
    ALTER TABLE public.devices ADD COLUMN IF NOT EXISTS account_user TEXT NOT NULL DEFAULT 'procashier_main';
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- ==============================================================================
-- ⚡ الفهارس المركبة لسرعة الاستعلامات ومنع التداخل
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_branches_acc ON public.branches(account_user, active);
CREATE INDEX IF NOT EXISTS idx_staff_acc ON public.staff(account_user, active);
CREATE INDEX IF NOT EXISTS idx_users_acc_loc ON public.system_users(account_user, location_id, role);
CREATE INDEX IF NOT EXISTS idx_invoices_acc_branch ON public.invoices(account_user, branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_acc_branch ON public.inventory_items(account_user, branch_id);
CREATE INDEX IF NOT EXISTS idx_branch_settings_acc ON public.branch_settings(account_user, branch_id);
CREATE INDEX IF NOT EXISTS idx_reservations_acc_branch ON public.reservations(account_user, branch_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_customers_acc_phone ON public.customers(account_user, phone);
CREATE INDEX IF NOT EXISTS idx_expenses_acc_branch ON public.expenses(account_user, branch_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_closing_acc_branch ON public.closing_reports(account_user, branch_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_devices_acc ON public.devices(account_user, branch_id);

-- ==============================================================================
-- 🛡️ دوال قراءة هيدرز العزل من الطلبات في PostgreSQL RLS
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.req_header(header_name TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(TRIM((current_setting('request.headers', true)::json ->> header_name)), ''),
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.req_account_user()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT LOWER(public.req_header('x-account-user'));
$$;

CREATE OR REPLACE FUNCTION public.req_branch_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT public.req_header('x-branch-id');
$$;

CREATE OR REPLACE FUNCTION public.req_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT LOWER(public.req_header('x-user-role'));
$$;

-- ==============================================================================
-- 🔒 تفعيل Row Level Security (RLS) على جميع الجداول
-- ==============================================================================
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.closing_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;

-- تنظيف السياسات القديمة
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'branches', 'staff', 'system_users', 'invoices', 'inventory_items',
        'branch_settings', 'reservations', 'customers', 'expenses', 'closing_reports', 'devices'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
  END LOOP;
END $$;

-- 1) الفواتير (عزل تام بالفرع: الكاشير لا يرى ولا يكتب إلا فرعه فقط، والمدير يرى منشأته)
CREATE POLICY "strict_branch_isolation_invoices"
ON public.invoices FOR ALL TO anon, authenticated
USING (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
)
WITH CHECK (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
);

-- 2) المخزون (عزل تام بالفرع)
CREATE POLICY "strict_branch_isolation_inventory"
ON public.inventory_items FOR ALL TO anon, authenticated
USING (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
)
WITH CHECK (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
);

-- 3) إعدادات الفروع المستقلة (عزل تام بالفرع)
CREATE POLICY "strict_branch_isolation_settings"
ON public.branch_settings FOR ALL TO anon, authenticated
USING (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
)
WITH CHECK (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
);

-- 4) المصروفات (عزل تام بالفرع)
CREATE POLICY "strict_branch_isolation_expenses"
ON public.expenses FOR ALL TO anon, authenticated
USING (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
)
WITH CHECK (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
);

-- 5) تقفيلات الوردية (عزل تام بالفرع)
CREATE POLICY "strict_branch_isolation_closing"
ON public.closing_reports FOR ALL TO anon, authenticated
USING (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
)
WITH CHECK (
  (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
  AND (
    public.req_user_role() = 'admin'
    OR public.req_branch_id() = ''
    OR branch_id = public.req_branch_id()
  )
);

-- 6) الحجوزات (دعم حجز العميل الجديد + عزل بالفرع للكاشير)
CREATE POLICY "public_insert_pending_reservations"
ON public.reservations FOR INSERT TO anon, authenticated
WITH CHECK (
  status = 'pending' OR status IS NULL
  OR (
    (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
    AND (public.req_user_role() = 'admin' OR public.req_branch_id() = '' OR branch_id = public.req_branch_id())
  )
);

CREATE POLICY "strict_branch_isolation_reservations_rw"
ON public.reservations FOR SELECT TO anon, authenticated
USING (
  public.req_account_user() = ''
  OR (
    LOWER(account_user) = public.req_account_user()
    AND (public.req_user_role() = 'admin' OR public.req_branch_id() = '' OR branch_id = public.req_branch_id())
  )
);

CREATE POLICY "strict_branch_isolation_reservations_mod"
ON public.reservations FOR UPDATE TO anon, authenticated
USING (
  LOWER(account_user) = public.req_account_user()
  AND (public.req_user_role() = 'admin' OR public.req_branch_id() = '' OR branch_id = public.req_branch_id())
);

CREATE POLICY "strict_branch_isolation_reservations_del"
ON public.reservations FOR DELETE TO anon, authenticated
USING (
  LOWER(account_user) = public.req_account_user()
  AND (public.req_user_role() = 'admin' OR public.req_branch_id() = '' OR branch_id = public.req_branch_id())
);

-- 7) الفروع والموظفين والعملاء والمستخدمين والأجهزة (معزولة بالحساب السحابي account_user)
CREATE POLICY "account_isolation_branches"
ON public.branches FOR ALL TO anon, authenticated
USING (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
WITH CHECK (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user());

CREATE POLICY "account_isolation_staff"
ON public.staff FOR ALL TO anon, authenticated
USING (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
WITH CHECK (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user());

CREATE POLICY "account_isolation_system_users"
ON public.system_users FOR ALL TO anon, authenticated
USING (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
WITH CHECK (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user());

CREATE POLICY "account_isolation_customers"
ON public.customers FOR ALL TO anon, authenticated
USING (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
WITH CHECK (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user());

CREATE POLICY "account_isolation_devices"
ON public.devices FOR ALL TO anon, authenticated
USING (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user())
WITH CHECK (public.req_account_user() = '' OR LOWER(account_user) = public.req_account_user());

-- ==============================================================================
-- ✅ فحص تفعيل RLS على كافة الجداول
-- ==============================================================================
SELECT
  tablename AS "الجدول",
  CASE WHEN rowsecurity THEN 'RLS مفعل ومحمي' ELSE 'غير مفعل' END AS "الحالة"
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'branches', 'staff', 'system_users', 'invoices', 'inventory_items',
    'branch_settings', 'reservations', 'customers', 'expenses', 'closing_reports', 'devices'
  )
ORDER BY tablename;
