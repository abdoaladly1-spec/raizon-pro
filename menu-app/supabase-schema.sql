-- Flare One Digital Menu - Supabase Schema
-- Run this in your Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Restaurant Settings Table
CREATE TABLE IF NOT EXISTS restaurant_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  name_en VARCHAR(255),
  phone VARCHAR(50) NOT NULL,
  whatsapp_number VARCHAR(50) NOT NULL,
  address TEXT,
  address_en TEXT,
  tax_rate DECIMAL(5,4) DEFAULT 0.14,
  delivery_fee DECIMAL(10,2) DEFAULT 0,
  min_order_for_free_delivery DECIMAL(10,2) DEFAULT 0,
  currency VARCHAR(10) DEFAULT 'EGP',
  currency_symbol VARCHAR(10) DEFAULT 'ج.م',
  opening_time TIME DEFAULT '08:00:00',
  closing_time TIME DEFAULT '23:00:00',
  is_open BOOLEAN DEFAULT true,
  logo_url TEXT,
  primary_color VARCHAR(7) DEFAULT '#FF6B35',
  secondary_color VARCHAR(7) DEFAULT '#2E2E2E',
  -- Dark mode colors
  dark_primary_color VARCHAR(7) DEFAULT '#FF8C42',
  dark_secondary_color VARCHAR(7) DEFAULT '#1A1A2E',
  dark_background_color VARCHAR(7) DEFAULT '#0F0F1A',
  dark_surface_color VARCHAR(7) DEFAULT '#1E1E2E',
  dark_text_color VARCHAR(7) DEFAULT '#F5F5F5',
  dark_text_secondary_color VARCHAR(7) DEFAULT '#B0B0B0',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Menu Categories Table
CREATE TABLE IF NOT EXISTS menu_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  name_en VARCHAR(255),
  description TEXT,
  description_en TEXT,
  image_url TEXT,
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Menu Items Table
CREATE TABLE IF NOT EXISTS menu_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id UUID REFERENCES menu_categories(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  name_en VARCHAR(255),
  description TEXT,
  description_en TEXT,
  price DECIMAL(10,2) NOT NULL,
  image_url TEXT,
  is_available BOOLEAN DEFAULT true,
  is_popular BOOLEAN DEFAULT false,
  prep_time_minutes INTEGER,
  calories INTEGER,
  allergens TEXT[],
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Orders Table (for tracking)
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_number VARCHAR(50) UNIQUE NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_phone VARCHAR(50) NOT NULL,
  customer_address TEXT,
  table_number INTEGER,
  order_type VARCHAR(20) NOT NULL CHECK (order_type IN ('dine-in', 'takeaway', 'delivery')),
  items JSONB NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  tax DECIMAL(10,2) NOT NULL,
  delivery_fee DECIMAL(10,2) DEFAULT 0,
  total DECIMAL(10,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled')),
  whatsapp_sent BOOLEAN DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_menu_categories_active ON menu_categories(is_active, display_order);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id, is_available, display_order);
CREATE INDEX IF NOT EXISTS idx_menu_items_popular ON menu_items(is_popular, is_available, display_order);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(customer_phone);

-- Row Level Security (RLS)
ALTER TABLE restaurant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

-- Policies for public read access (customers browsing menu)
CREATE POLICY "Public can view restaurant settings" ON restaurant_settings
  FOR SELECT USING (true);

CREATE POLICY "Public can view active categories" ON menu_categories
  FOR SELECT USING (is_active = true);

CREATE POLICY "Public can view available items" ON menu_items
  FOR SELECT USING (is_available = true);

-- Policies for orders (customers can create, but only see their own)
CREATE POLICY "Anyone can create orders" ON orders
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Customers can view their own orders" ON orders
  FOR SELECT USING (true); -- In production, add phone-based filtering

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_restaurant_settings_updated_at
  BEFORE UPDATE ON restaurant_settings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_menu_categories_updated_at
  BEFORE UPDATE ON menu_categories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_menu_items_updated_at
  BEFORE UPDATE ON menu_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default restaurant settings
INSERT INTO restaurant_settings (;
  name, name_en, phone, whatsapp_number, address, address_en,
  tax_rate, delivery_fee, min_order_for_free_delivery,
  currency, currency_symbol, opening_time, closing_time, is_open
) VALUES (
  'فلير وان', 'Flare One',
  '+201012345678', '201012345678',
  'شارع التحرير، الدقي، الجيزة', 'Tahrir St, Dokki, Giza',
  0.14, 15.00, 200.00,
  'EGP', 'ج.م', '08:00:00', '23:00:00', true
) 

-- Insert sample categories (12 categories for better variety)
INSERT INTO menu_categories (name, name_en, description, description_en, display_order, is_active) VALUES;
  ('المشروبات الساخنة', 'Hot Drinks', 'أشهى المشروبات الساخنة', 'Delicious hot beverages', 1, true),
  ('المشروبات الباردة', 'Cold Drinks', 'مشروبات باردة منعشة', 'Refreshing cold beverages', 2, true),
  ('السندويشات', 'Sandwiches', 'سندويشات طازجة ولذيذة', 'Fresh and tasty sandwiches', 3, true),
  ('المقبلات', 'Appetizers', 'مقبلات شهية لبداية مثالية', 'Delicious appetizers for a perfect start', 4, true),
  ('الوجبات الرئيسية', 'Main Courses', 'وجبات رئيسية مشبعة', 'Hearty main courses', 5, true),
  ('الحلويات', 'Desserts', 'حلويات لذيذة', 'Delicious desserts', 6, true),
  ('السلطات', 'Salads', 'سلطات طازجة وصحية', 'Fresh and healthy salads', 7, true),
  ('المأكولات البحرية', 'Seafood', 'مأكولات بحرية طازجة', 'Fresh seafood dishes', 8, true),
  ('المشاوي', 'Grills', 'مشاوي على الفحم', 'Charcoal grilled specialties', 9, true),
  ('المعجنات', 'Pastries', 'معجنات طازجة ومقرمشة', 'Fresh and crispy pastries', 10, true),
  ('وجبات الأطفال', 'Kids Meals', 'وجبات مخصصة للأطفال', 'Special meals for kids', 11, true),
  ('العروض الخاصة', 'Special Offers', 'عروض وخصومات حصرية', 'Exclusive deals and discounts', 12, true)


-- ============================================
-- 100 SAMPLE MENU ITEMS
-- ============================================

-- 1. HOT DRINKS (10 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'قهوة تركية', 'Turkish Coffee', 'قهوة تركية أصيلة', 'Authentic Turkish coffee', 15.00, true, true, 3, 5, 1 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كابتشينو', 'Cappuccino', 'كابتشينو إيطالي بكريمة كثيفة', 'Italian cappuccino with thick foam', 25.00, true, true, 4, 120, 2 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'لاتيه', 'Latte', 'لاتيه بحليب طازج', 'Latte with fresh milk', 28.00, true, false, 4, 150, 3 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'لاتيه فانيليا', 'Vanilla Latte', 'لاتيه بنكهة الفانيليا', 'Vanilla flavored latte', 32.00, true, true, 4, 180, 4 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'لاتيه كراميل', 'Caramel Latte', 'لاتيه بنكهة الكراميل المملح', 'Salted caramel latte', 32.00, true, true, 4, 190, 5 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'موكا', 'Mocha', 'موكا شوكولاتة غنية', 'Rich chocolate mocha', 30.00, true, false, 4, 200, 6 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'شاي بالنعناع', 'Mint Tea', 'شاي أخضر بنعناع طازج', 'Green tea with fresh mint', 12.00, true, true, 2, 0, 7 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'شاي بالزعتر', 'Thyme Tea', 'شاي أعشاب بالزعتر البري', 'Wild thyme herbal tea', 15.00, true, false, 3, 0, 8 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'شاي زنجبيل', 'Ginger Tea', 'شاي زنجبيل طازج مع عسل', 'Fresh ginger tea with honey', 18.00, true, true, 3, 30, 9 FROM menu_categories WHERE name = 'المشروبات الساخنة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'شوكولاتة ساخنة', 'Hot Chocolate', 'شوكولاتة ساخنة غنية بالكاكاو', 'Rich hot chocolate with cocoa', 35.00, true, true, 4, 250, 10 FROM menu_categories WHERE name = 'المشروبات الساخنة'


-- 2. COLD DRINKS (10 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عصير برتقال طازج', 'Fresh Orange Juice', 'عصر برتقال طبيعي 100%', '100% natural orange juice', 30.00, true, true, 3, 110, 1 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عصير مانجو', 'Mango Juice', 'عصير مانجو طبيعي', 'Natural mango juice', 32.00, true, true, 3, 130, 2 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عصير فراولة', 'Strawberry Juice', 'عصير فراولة طازجة', 'Fresh strawberry juice', 32.00, true, true, 3, 120, 3 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'موهيتو فراولة', 'Strawberry Mojito', 'موهيتو منعش بفراولة طازجة', 'Refreshing mojito with fresh strawberries', 35.00, true, true, 4, 140, 4 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'موهيتو ليمون', 'Lemon Mojito', 'موهيتو ليمون منعش', 'Refreshing lemon mojito', 30.00, true, false, 3, 90, 5 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'آيس كوفي', 'Iced Coffee', 'قهوة باردة بثلج', 'Cold coffee with ice', 28.00, true, false, 2, 80, 6 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'آيس لاتيه', 'Iced Latte', 'لاتيه مثلج', 'Iced latte', 30.00, true, true, 3, 150, 7 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'فرابتشينو', 'Frappuccino', 'فرابتشينو قهوة مثلج', 'Coffee frappuccino', 38.00, true, true, 4, 280, 8 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'ماء معدني', 'Mineral Water', 'ماء معدني طبيعي', 'Natural mineral water', 8.00, true, false, 1, 0, 9 FROM menu_categories WHERE name = 'المشروبات الباردة'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'مشروب طاقة', 'Energy Drink', 'مشروب طاقة منعش', 'Refreshing energy drink', 25.00, true, false, 1, 110, 10 FROM menu_categories WHERE name = 'المشروبات الباردة'


-- 3. SANDWICHES (12 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش دجاج مشوي', 'Grilled Chicken Sandwich', 'صدور دجاج مشوية مع خضار طازجة', 'Grilled chicken breast with fresh vegetables', 55.00, true, true, 10, 450, 1 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش برجر', 'Burger Sandwich', 'لحمة بقري مع جبنة وصلصة خاصة', 'Beef patty with cheese and special sauce', 65.00, true, true, 12, 580, 2 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش فلافل', 'Falafel Sandwich', 'فلافل مقرمشة مع طحينة وسلطة', 'Crispy falafel with tahini and salad', 25.00, true, false, 8, 380, 3 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش شاورما دجاج', 'Chicken Shawarma', 'شاورما دجاج مع ثومية ومخللات', 'Chicken shawarma with garlic sauce and pickles', 45.00, true, true, 8, 420, 4 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش شاورما لحم', 'Beef Shawarma', 'شاورما لحم مع طحينة وبصل', 'Beef shawarma with tahini and onions', 50.00, true, true, 8, 480, 5 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش تونة', 'Tuna Sandwich', 'تونة مع مايونيز وخس', 'Tuna with mayo and lettuce', 35.00, true, false, 5, 320, 6 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش جبنة', 'Cheese Sandwich', 'جبنة موتزاريلا مع طماطم وريحان', 'Mozzarella with tomato and basil', 30.00, true, false, 5, 280, 7 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش نقانق', 'Sausage Sandwich', 'نقانق مشوية مع كاتشب وخردل', 'Grilled sausages with ketchup and mustard', 40.00, true, false, 8, 450, 8 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش برجر دجاج', 'Chicken Burger', 'برجر دجاج مقرمش مع جبنة', 'Crispy chicken burger with cheese', 55.00, true, true, 10, 520, 9 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش بطاطس', 'Potato Sandwich', 'بطاطس مهروسة مع جبنة', 'Mashed potato with cheese', 28.00, true, false, 6, 350, 10 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش لحم مقدد', 'Bacon Sandwich', 'لحم مقدد مع بيض وجبنة', 'Bacon with egg and cheese', 50.00, true, true, 8, 500, 11 FROM menu_categories WHERE name = 'السندويشات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سندويش خضار', 'Veggie Sandwich', 'خضار مشوية مع حمص', 'Grilled vegetables with hummus', 35.00, true, false, 7, 250, 12 FROM menu_categories WHERE name = 'السندويشات'


-- 4. APPETIZERS (8 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'بطاطس مقلية', 'French Fries', 'بطاطس ذهبية مقرمشة', 'Golden crispy french fries', 30.00, true, true, 8, 320, 1 FROM menu_categories WHERE name = 'المقبلات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'بطاطس بالجبنة', 'Cheese Fries', 'بطاطس مع جبنة شيدر ولحم مقدد', 'Fries with cheddar cheese and bacon', 40.00, true, true, 10, 450, 2 FROM menu_categories WHERE name = 'المقبلات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'حلقات بصل', 'Onion Rings', 'بصل مقلي بطبقة مقرمشة', 'Crispy battered onion rings', 28.00, true, false, 8, 280, 3 FROM menu_categories WHERE name = 'المقبلات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'ناجتس دجاج', 'Chicken Nuggets', 'قطع دجاج مقرمشة', 'Crispy chicken nuggets', 40.00, true, true, 10, 350, 4 FROM menu_categories WHERE name = 'المقبلات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'أصابع موزاريلا', 'Mozzarella Sticks', 'أصابع جبنة موزاريلا مقلية', 'Fried mozzarella cheese sticks', 38.00, true, true, 8, 320, 5 FROM menu_categories WHERE name = 'المقبلات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'فطر مقلي', 'Fried Mushrooms', 'فطر طازج مقلي', 'Fried fresh mushrooms', 35.00, true, false, 8, 200, 6 FROM menu_categories WHERE name = 'المقبلات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'جمبري مقلي', 'Fried Shrimp', 'جمبري مقلي بصلصة كوكتيل', 'Fried shrimp with cocktail sauce', 55.00, true, true, 10, 280, 7 FROM menu_categories WHERE name = 'المقبلات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة سيزر', 'Caesar Salad', 'خس روماني مع صلصة سيزر وجبنة بارميزان', 'Romaine lettuce with Caesar dressing and parmesan', 45.00, true, false, 5, 180, 8 FROM menu_categories WHERE name = 'المقبلات'


-- 5. MAIN COURSES (10 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'وجبة برجر كاملة', 'Complete Burger Meal', 'برجر + بطاطس + مشروب', 'Burger + fries + drink', 95.00, true, true, 15, 850, 1 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'وجبة دجاج مشوي', 'Grilled Chicken Meal', 'دجاج مشوي + أرز + سلطة', 'Grilled chicken + rice + salad', 85.00, true, true, 15, 650, 2 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'مكرونة بشاميل', 'Pasta Bechamel', 'مكرونة بالبشاميل واللحمة', 'Pasta with bechamel and minced meat', 70.00, true, false, 12, 520, 3 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'مكرونة بولونيز', 'Bolognese Pasta', 'مكرونة بصلصة لحم طماطم', 'Pasta with tomato meat sauce', 65.00, true, true, 12, 480, 4 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'ستيك لحم', 'Beef Steak', 'ستيك بقري مع بطاطس مشوية', 'Beef steak with roasted potatoes', 150.00, true, true, 20, 700, 5 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'فراخ مشوية', 'Grilled Chicken', 'دجاج مشوي كامل مع أرز وسلطة', 'Whole grilled chicken with rice and salad', 120.00, true, true, 25, 800, 6 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سمك مشوي', 'Grilled Fish', 'سمك مشوي مع خضار سوتيه', 'Grilled fish with sautéed vegetables', 110.00, true, true, 18, 550, 7 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كبسة دجاج', 'Chicken Kabsa', 'أرز كبسة مع دجاج ومكسرات', 'Kabsa rice with chicken and nuts', 80.00, true, true, 20, 680, 8 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'مندي لحم', 'Lamb Mandi', 'أرز مندي مع لحم طري', 'Mandi rice with tender lamb', 130.00, true, true, 25, 850, 9 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'لازانيا', 'Lasagna', 'لازانيا باللحمة والجبنة', 'Meat and cheese lasagna', 75.00, true, false, 15, 580, 10 FROM menu_categories WHERE name = 'الوجبات الرئيسية'


-- 6. DESSERTS (10 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كنافة بالقشطة', 'Kunafa with Cream', 'كنافة نابلسية بقشطة طازجة', 'Nabulsi kunafa with fresh cream', 45.00, true, true, 5, 420, 1 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كنافة بالمكسرات', 'Kunafa with Nuts', 'كنافة بمكسرات مشكلة', 'Kunafa with mixed nuts', 50.00, true, true, 5, 480, 2 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'آيس كريم', 'Ice Cream', 'آيس كريم بفانيليا وشوكولاتة', 'Vanilla and chocolate ice cream', 25.00, true, false, 2, 180, 3 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'آيس كريم فراولة', 'Strawberry Ice Cream', 'آيس كريم فراولة طبيعي', 'Natural strawberry ice cream', 28.00, true, false, 2, 200, 4 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كيك شوكولاتة', 'Chocolate Cake', 'قطعة كيك شوكولاتة غنية', 'Rich chocolate cake slice', 35.00, true, true, 3, 380, 5 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'تشيز كيك', 'Cheesecake', 'تشيز كيك بالتوت البري', 'Wild berry cheesecake', 40.00, true, true, 3, 350, 6 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'تيراميسو', 'Tiramisu', 'تيراميسو إيطالي أصيل', 'Authentic Italian tiramisu', 42.00, true, true, 3, 320, 7 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'مهلبية', 'Mahalabia', 'مهلبية بماء ورد وفستق', 'Rose water pudding with pistachio', 25.00, true, false, 2, 150, 8 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'أرز بحليب', 'Rice Pudding', 'أرز بحليب بالقرفة والزبيب', 'Rice pudding with cinnamon and raisins', 22.00, true, false, 2, 180, 9 FROM menu_categories WHERE name = 'الحلويات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'وافل', 'Waffle', 'وافل بصلصة شوكولاتة وموز', 'Waffle with chocolate sauce and banana', 38.00, true, true, 5, 400, 10 FROM menu_categories WHERE name = 'الحلويات'


-- 7. SALADS (8 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة يونانية', 'Greek Salad', 'خيار، طماطم، زيتون، جبنة فيتا', 'Cucumber, tomato, olives, feta cheese', 40.00, true, true, 5, 150, 1 FROM menu_categories WHERE name = 'السلطات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة دجاج', 'Chicken Salad', 'صدر دجاج مشوي مع خضار مشكلة', 'Grilled chicken breast with mixed vegetables', 50.00, true, true, 8, 280, 2 FROM menu_categories WHERE name = 'السلطات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة تونة', 'Tuna Salad', 'تونة مع ذرة وخضار', 'Tuna with corn and vegetables', 45.00, true, false, 5, 220, 3 FROM menu_categories WHERE name = 'السلطات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة فواكه', 'Fruit Salad', 'فواكه مشكلة طازجة', 'Fresh mixed fruits', 35.00, true, true, 5, 120, 4 FROM menu_categories WHERE name = 'السلطات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة قرنبيط', 'Cauliflower Salad', 'قرنبيط مشوي مع طحينة', 'Roasted cauliflower with tahini', 38.00, true, false, 8, 180, 5 FROM menu_categories WHERE name = 'السلطات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة كينوا', 'Quinoa Salad', 'كينوا مع خضار مشوية', 'Quinoa with roasted vegetables', 55.00, true, true, 10, 300, 6 FROM menu_categories WHERE name = 'السلطات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة أفوكادو', 'Avocado Salad', 'أفوكادو مع طماطم كرزية', 'Avocado with cherry tomatoes', 48.00, true, true, 5, 250, 7 FROM menu_categories WHERE name = 'السلطات'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطة روكا', 'Arugula Salad', 'روكا مع جبنة بارميزان وصلصة بلسميك', 'Arugula with parmesan and balsamic', 42.00, true, false, 5, 160, 8 FROM menu_categories WHERE name = 'السلطات'


-- 8. SEAFOOD (8 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'جمبري مشوي', 'Grilled Shrimp', 'جمبري مشوي بالزبدة والثوم', 'Grilled shrimp with butter and garlic', 85.00, true, true, 12, 250, 1 FROM menu_categories WHERE name = 'المأكولات البحرية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سمك فيليه', 'Fish Fillet', 'فيليه سمك مقلي مع صلصة تارتار', 'Fried fish fillet with tartar sauce', 75.00, true, true, 10, 350, 2 FROM menu_categories WHERE name = 'المأكولات البحرية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كالاماري', 'Calamari', 'حلقة حبار مقلي', 'Fried calamari rings', 65.00, true, true, 8, 280, 3 FROM menu_categories WHERE name = 'المأكولات البحرية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'بلح البحر', 'Mussels', 'بلح البحر بصلصة كريمة', 'Mussels in cream sauce', 70.00, true, false, 10, 300, 4 FROM menu_categories WHERE name = 'المأكولات البحرية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سلطعون', 'Crab', 'سلطعون مطبوخ بالزبدة', 'Butter cooked crab', 120.00, true, true, 15, 320, 5 FROM menu_categories WHERE name = 'المأكولات البحرية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'روبيان جامبو', 'Jumbo Shrimp', 'روبيان كبير مشوي', 'Large grilled shrimp', 95.00, true, true, 12, 280, 6 FROM menu_categories WHERE name = 'المأكولات البحرية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سي فود مشكل', 'Seafood Platter', 'تشكيلة مأكولات بحرية', 'Mixed seafood platter', 180.00, true, true, 20, 600, 7 FROM menu_categories WHERE name = 'المأكولات البحرية'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سمك سلمون', 'Salmon', 'سلمون مشوي مع صوص صويا', 'Grilled salmon with soy sauce', 110.00, true, true, 12, 400, 8 FROM menu_categories WHERE name = 'المأكولات البحرية'


-- 9. GRILLS (8 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كباب لحم', 'Lamb Kebab', 'كباب لحم ضأن على الفحم', 'Charcoal grilled lamb kebab', 85.00, true, true, 15, 450, 1 FROM menu_categories WHERE name = 'المشاوي'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كباب دجاج', 'Chicken Kebab', 'كباب دجاج متبل', 'Marinated chicken kebab', 70.00, true, true, 12, 380, 2 FROM menu_categories WHERE name = 'المشاوي'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'شيش طاووق', 'Shish Tawook', 'مكعبات دجاج مشوية', 'Grilled chicken cubes', 65.00, true, true, 12, 350, 3 FROM menu_categories WHERE name = 'المشاوي'


INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كفتة', 'Kofta', 'كفتة لحم مع بصل وبهارات', 'Minced meat kofta with onions', 75.00, true, true, 15, 420, 4 FROM menu_categories WHERE name = 'المشاوي'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'ريش غنم', 'Lamb Chops', 'ريش غنم مشوية', 'Grilled lamb chops', 130.00, true, true, 18, 550, 5 FROM menu_categories WHERE name = 'المشاوي'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'مشاوي مشكل', 'Mixed Grill', 'تشكيلة مشاوي متنوعة', 'Assorted grilled meats', 160.00, true, true, 20, 800, 6 FROM menu_categories WHERE name = 'المشاوي'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سجق', 'Sausage', 'سجق بلدي مشوي', 'Grilled local sausage', 55.00, true, false, 10, 380, 7 FROM menu_categories WHERE name = 'المشاوي'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كبد مشوي', 'Grilled Liver', 'كبد دجاج مشوي', 'Grilled chicken liver', 45.00, true, false, 8, 250, 8 FROM menu_categories WHERE name = 'المشاوي'
ON CONFLICT DO NOTHING.

-- 10. PASTRIES (8 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'فطيرة سبانخ', 'Spinach Pie', 'فطيرة سبانخ وجبنة', 'Spinach and cheese pie', 30.00, true, true, 8, 280, 1 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'فطيرة لحمة', 'Meat Pie', 'فطيرة لحمة مع بصل', 'Meat and onion pie', 32.00, true, true, 8, 300, 2 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'فطيرة جبنة', 'Cheese Pie', 'فطيرة جبنة بيضاء', 'White cheese pie', 28.00, true, false, 8, 250, 3 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'سمبوسة', 'Samosa', 'سمبوسة لحمة/جبنة', 'Meat/cheese samosa', 25.00, true, true, 6, 220, 4 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'بيتزا مارغريتا', 'Margherita Pizza', 'بيتزا طماطم وجبنة', 'Tomato and cheese pizza', 70.00, true, true, 15, 550, 5 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'بيتزا ببروني', 'Pepperoni Pizza', 'بيتزا ببروني وجبنة', 'Pepperoni and cheese pizza', 80.00, true, true, 15, 620, 6 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عيش طازج', 'Fresh Bread', 'عيش بلدي طازج', 'Fresh local bread', 5.00, true, false, 1, 80, 7 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'كرواسون', 'Croissant', 'كرواسون زبدة فرنسي', 'French butter croissant', 22.00, true, true, 3, 200, 8 FROM menu_categories WHERE name = 'المعجنات'
ON CONFLICT DO NOTHING.

-- 11. KIDS MEALS (6 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'برجر أطفال', 'Kids Burger', 'برجر صغير مع بطاطس', 'Mini burger with fries', 45.00, true, true, 10, 350, 1 FROM menu_categories WHERE name = 'وجبات الأطفال'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'ناجتس أطفال', 'Kids Nuggets', 'ناجتس دجاج مع بطاطس', 'Chicken nuggets with fries', 40.00, true, true, 10, 300, 2 FROM menu_categories WHERE name = 'وجبات الأطفال'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'مكرونة أطفال', 'Kids Pasta', 'مكرونة بصلصة طماطم', 'Pasta with tomato sauce', 35.00, true, false, 8, 280, 3 FROM menu_categories WHERE name = 'وجبات الأطفال'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'دجاج مشوي أطفال', 'Kids Grilled Chicken', 'دجاج مشوي مع أرز', 'Grilled chicken with rice', 50.00, true, true, 12, 320, 4 FROM menu_categories WHERE name = 'وجبات الأطفال'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'بف بكيت أطفال', 'Kids Beef Pocket', 'بف بحشو لحمة', 'Beef filled puff pastry', 35.00, true, false, 8, 250, 5 FROM menu_categories WHERE name = 'وجبات الأطفال'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'آيس كريم أطفال', 'Kids Ice Cream', 'آيس كريم مع صوص شوكولاتة', 'Ice cream with chocolate sauce', 20.00, true, true, 2, 150, 6 FROM menu_categories WHERE name = 'وجبات الأطفال'
ON CONFLICT DO NOTHING.

-- 12. SPECIAL OFFERS (6 items)
INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عرض الغداء', 'Lunch Deal', 'وجبة رئيسية + مشروب + حلى', 'Main course + drink + dessert', 85.00, true, true, 15, 700, 1 FROM menu_categories WHERE name = 'العروض الخاصة'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عرض العشاء', 'Dinner Deal', 'مشاوي مشكل + سلطة + مشروب', 'Mixed grill + salad + drink', 130.00, true, true, 20, 850, 2 FROM menu_categories WHERE name = 'العروض الخاصة'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عرض العائلة', 'Family Deal', '2 وجبة رئيسية + 2 مقبلات + 2 مشروب', '2 mains + 2 appetizers + 2 drinks', 220.00, true, true, 25, 1500, 3 FROM menu_categories WHERE name = 'العروض الخاصة'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عرض الأصدقاء', 'Friends Deal', '4 سندويشات + 4 بطاطس + 4 مشروبات', '4 sandwiches + 4 fries + 4 drinks', 180.00, true, true, 15, 1200, 4 FROM menu_categories WHERE name = 'العروض الخاصة'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عرض الحلويات', 'Dessert Deal', '3 حلى + 3 مشروبات ساخنة', '3 desserts + 3 hot drinks', 95.00, true, true, 5, 600, 5 FROM menu_categories WHERE name = 'العروض الخاصة'
ON CONFLICT DO NOTHING.

INSERT INTO menu_items (category_id, name, name_en, description, description_en, price, is_available, is_popular, prep_time_minutes, calories, display_order);
SELECT id, 'عرض الفطور', 'Breakfast Deal', 'فول + بيض + جبنة + عيش + شاي', 'Beans + eggs + cheese + bread + tea', 45.00, true, true, 10, 500, 6 FROM menu_categories WHERE name = 'العروض الخاصة'
