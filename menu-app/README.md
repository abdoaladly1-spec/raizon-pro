# فلير وان - منيو رقمي (Flare One Digital Menu)

نظام منيو رقمي احترافي للمطاعم والكافيهات، مبني بـ React 18 + TypeScript + Vite + Tailwind CSS، مع Supabase كقاعدة بيانات سحابية.

## ✨ المميزات

- 🌐 **دعم كامل للغتين**: عربي (RTL) وإنجليزي (LTR)
- 📱 **PWA جاهز**: يعمل كتطبيق مثبت على الهاتف
- 🍔 **إدارة منيو سحابية**: عبر Supabase مع تحديث فوري
- 🛒 **سلة طلبات ذكية**: محفوظة في الكوكيز (بدون تسجيل دخول)
- 📍 **أنواع طلبات متعددة**: استلام داخل المطعم (رقم طاولة) / استلام من المطعم / توصيل
- 📲 **إرسال عبر واتساب**: يرسل الطلب منسقاً مباشرة للكاشير
- 🎨 **UI/UX احترافي**: تصميم عصري، أنيميشن سلسة، تجربة مستخدم ممتازة
- ⚡ **أداء عالي**: Code splitting، Lazy loading، تحسين للصور

## 🚀 البدء السريع

### 1. تثبيت التبعيات

```bash
cd menu-app
npm install
```

### 2. إعداد Supabase

1. أنشئ مشروع جديد في [Supabase](https://supabase.com)
2. شغل ملف `supabase-schema.sql` في SQL Editor لإنشاء الجداول والبيانات التجريبية
3. انسخ `Project URL` و `anon public key` من Settings > API

### 3. متغيرات البيئة

أنشئ ملف `.env` في جذر المشروع:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
VITE_RESTAURANT_PHONE=+201012345678
VITE_WHATSAPP_NUMBER=201012345678
```

### 4. تشغيل المشروع

```bash
# تطوير
npm run dev

# بناء للإنتاج
npm run build

# معاينة البناء
npm run preview
```

## 📁 هيكل المشروع

```
menu-app/
├── public/
│   ├── manifest.webmanifest    # PWA Manifest
│   ├── favicon.svg
│   └── icons/                  # أيقونات PWA
├── src/
│   ├── components/             # مكونات قابلة لإعادة الاستخدام
│   │   ├── Layout.tsx          # التخطيط الرئيسي (Header + Footer)
│   │   ├── MenuCategory.tsx    # بطاقة قسم المنيو
│   │   ├── MenuItem.tsx        # بطاقة صنف (Grid/List/Popular)
│   │   ├── Cart.tsx            # سلة الطلبات
│   │   └── CheckoutForm.tsx    # نموذج إتمام الطلب
│   ├── pages/                  # صفحات التطبيق
│   │   ├── HomePage.tsx        # الصفحة الرئيسية
│   │   ├── MenuPage.tsx        # صفحة المنيو
│   │   ├── CartPage.tsx        # صفحة السلة
│   │   └── CheckoutPage.tsx    # صفحة الدفع
│   ├── hooks/                  # Custom Hooks
│   │   ├── useCart.ts          # إدارة السلة
│   │   └── useMenu.ts          # جلب المنيو من Supabase
│   ├── lib/                    # مكتبات وأدوات
│   │   ├── types.ts            # TypeScript Types
│   │   ├── cookies.ts          # إدارة الكوكيز
│   │   ├── whatsapp.ts         # توليد روابط الواتساب
│   │   ├── supabase.ts         # عميل Supabase
│   │   ├── i18n.ts             # الترجمة (i18next)
│   │   └── utils.ts            # دوال مساعدة
│   ├── App.tsx                 # التطبيق الرئيسي + Routing
│   ├── main.tsx                # نقطة الدخول
│   └── index.css               # أنماط عامة + Tailwind
├── supabase-schema.sql         # مخطط قاعدة البيانات
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
└── README.md
```

## 🗄️ قاعدة البيانات (Supabase)

### الجداول الرئيسية

| الجدول | الوصف |
|----------|---------|
| `restaurant_settings` | إعدادات المطعم (الاسم، الهاتف، واتساب، الضريبة، التوصيل، الألوان) |
| `menu_categories` | أقسام المنيو (مشروبات، سندويشات، مقبلات، إلخ) |
| `menu_items` | أصناف المنيو (الاسم، السعر، الوصف، الصورة، التوافر، الشعبية) |
| `orders` | الطلبات المرسلة (للتتبع والتحليل) |

### سياسات الأمان (RLS)

- **قراءة عامة**: العملاء يستطيعون رؤية المنيو والإعدادات
- **إنشاء طلبات**: أي شخص يستطيع إنشاء طلب
- **إدارة المحتوى**: تتطلب مصادقة (للوحة تحكم المدير مستقبلاً)

## 🌐 دعم اللغات

النظام يدعم لغتين افتراضياً:
- **العربية (افتراضي)**: RTL، خط Tajawal
- **الإنجليزية**: LTR، خط Inter

إضافة لغات جديدة:
1. أضف الكود في `src/lib/i18n.ts` تحت `resources`
2. أضف خيار اللغة في `Layout.tsx`

## 📱 PWA (تطبيق ويب تقدمي)

المشروع مُعد كـ PWA كامل:
- **Manifest**: `public/manifest.webmanifest`
- **Service Worker**: يُضاف تلقائياً عبر Vite PWA plugin
- **أيقونات**: ضعها في `public/icons/` بأحجام: 72، 96، 128، 144، 152، 192، 384، 512
- **التثبيت**: يظهر تلقائياً في المتصفحات المدعومة

## 🎨 التخصيص

### الألوان

عدّل `tailwind.config.js` لتغيير الألوان:

```js
theme: {
  extend: {
    colors: {
      primary: {
        500: '#FF6B35',  // اللون الأساسي
        600: '#E85A2D',
        // ...
      }
    }
  }
}
```

### إعدادات المطعم

عدّل بيانات `restaurant_settings` في Supabase أو شغل SQL مخصص.

## 📲 تنسيق رسالة الواتساب

الطلب يُرسل بالتنسيق التالي:

```
🍽️ *طلب جديد - فلير وان*

👤 *العميل:* أحمد محمد علي
📱 *الهاتف:* 01012345678
🏠 *العنوان:* شارع التحرير، الدقي
🍽️ *نوع الطلب:* استلام داخل المطعم
🪑 *رقم الطاولة:* 12

─────────────────
🧾 *تفاصيل الطلب:*

1x برجر كلاسيك ............ 65 ج.م
1x بطاطس مقلية ............. 30 ج.م
2x كولا ................................ 24 ج.م

─────────────────
💰 *الإجمالي:* 119 ج.م
⏰ *الوقت:* 2:30 PM | 26/11/2026
📋 *حالة الطلب:* قيد الانتظار

🏪 فلير وان | +201012345678
```

## 🔧 الأوامر المتاحة

```bash
npm run dev        # خادم التطوير (port 5173)
npm run build      # بناء للإنتاج
npm run preview    # معاينة البناء
npm run lint       # فحص الكود
```

## 📦 النشر

### Vercel (موصى به)

```bash
npm i -g vercel
vercel
```

### Netlify

```bash
npm run build
# ارفع مجلد dist/
```

### Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 4173
CMD ["npm", "run", "preview", "--", "--host", "0.0.0.0", "--port", "4173"]
```

## 🛠️ التقنيات المستخدمة

| التقنية | الإصدار | الاستخدام |
|-----------|---------|-----------|
| React | 18.2 | واجهة المستخدم |
| TypeScript | 5.3 | كتابة الكود |
| Vite | 5.0 | أداة البناء |
| Tailwind CSS | 3.4 | التصميم |
| Supabase | 2.39 | قاعدة البيانات + Realtime |
| i18next | 23.7 | الترجمة |
| React Router | 6.22 | التوجيه |
| Lucide React | 0.303 | الأيقونات |

## 📝 الترخيص

مشروع خاص - جميع الحقوق محفوظة لـ **فلير وان**

## 🤝 المساهمة

هذا مشروع خاص. للتعديلات، تواصل مع فريق التطوير.

---

**تم التطوير بـ ❤️ لفريق فلير وان**