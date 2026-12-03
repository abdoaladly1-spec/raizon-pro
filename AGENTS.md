# 🚀 Flare One (فلير وان) - Developer & AI Agent Context Guide

> **ملاحظة لأي ذكاء اصطناعي (AI Agent) أو مطور يعمل على هذا المشروع مستقبلاً:**
> هذا الملف يحتوي على التوثيق الفني الكامل، المعمارية البرمجية، بيانات الاعتماد والمفاتيح، وخريطة الملفات لتتمكن من فهم وتعديل النظام مباشرة دون أي التباس.

---

## 🌟 1. هوية المشروع (Brand Identity)
* **الاسم الرسمي:** **فلير وان - Flare One** (نظام نقاط البيع والكاشير وإدارة صالونات الحلاقة والعناية الرجالية).
* **الشعار الرسمي (Logo):** موجود في `logo.png`، `public/logo.png`، ومضمّن كـ Base64 Data URI في `lib/logoData.ts` (`FLARE_ONE_LOGO_URI` و `RAIZON_LOGO_URI`) لضمان ظهوره في كافة الفواتير، الإيصالات، شاشات التوقف، والتطبيق بدون مشاكل مسارات.
* **الألوان والسمات البصرية:**
  - الطابع الفاخر الداكن (Executive Midnight Dark / Charcoal): `#0B0D18` و `#070A12`.
  - لون التمييز الرئيسي (Emerald Green & Cosmic Purple): `#10B981` (زمردي هادئ للمواعيد والتأكيدات) و `#7C3AED` (بنفسجي ملكي للعلامة التجارية).

---

## 🔑 2. مفاتيح الأمان وبيانات الاعتماد (Security & Credentials)

> **تنبيه أمني:** لا تُكتب أي كلمات مرور أو مفاتيح سرية أو Tokens حقيقية داخل هذا الملف أو داخل Git. تُضبط كافة القيم الحساسة عبر متغيرات البيئة (`.env` / `server/.env` / `website/.env` المستبعدة عبر `.gitignore`).

| المتغير البيئي | المصدر | الاستخدام |
| :--- | :--- | :--- |
| **DEVELOPER_PASSCODE** | `process.env.DEVELOPER_PASSCODE` | كود المطور لفتح الباتشر وتوليد التراخيص (لا يُحفظ في الواجهة الأمامية) |
| **ADMIN_PASSCODE** | `process.env.ADMIN_PASSCODE` | كود المدير السحابي للتحقق على الخادم فقط |
| **SUPABASE_URL** | `process.env.SUPABASE_URL` | رابط قاعدة البيانات السحابية |
| **SUPABASE_KEY** | `process.env.SUPABASE_KEY` (Anon) / `SUPABASE_SERVICE_ROLE_KEY` (Server only) | مفتاح سوبابيز (مفتاح الخدمة للخادم فقط) |
| **SESSION_SECRET** | `process.env.SESSION_SECRET` | مفتاح توقيع وحماية الجلسات HMAC (256-bit عشوائي) |
| **SYSTEM_SALT** | `process.env.SYSTEM_SALT` | الملح الأمني لتشفير الجلسات |
| **GITHUB_TOKEN & Repo** | `process.env.GITHUB_TOKEN`<br>`abdoaladly1-spec/raizon-pro` | التحديثات السحابية ومستودع الكود (يُحفظ في Git Credential Manager / البيئة فقط) |

---

## 🏗️ 3. المعمارية الفنية للمشروع (Architecture Overview)

يتكون المشروع من 4 مكونات رئيسية مترابطة سحابياً ولحظياً:

```mermaid
flowchart TD
    Customer["العميل (Web PWA / Mobile)"] -->|حجز موعد / استعلام| Supabase[("Supabase Cloud\nRealtime + DB")]
    Supabase -->|مزامنة فورية + رنين صوتي| CashierApp["تطبيق الكاشير المكتبي\n(React + Electron)"]
    CashierApp -->|تحويل الحجز لفاتورة| POS["نقاط البيع والمبيعات"]
    CashierApp -->|مزامنة الفروع المركزية| BranchHub["مركز الفروع الموحد"]
    FlutterApp["تطبيق الموبايل (Flutter)\nAndroid & iOS"] -->|إدارة المدير وحجز العملاء| Supabase
```

### 1. تطبيق الكاشير المكتبي (Desktop POS Application)
* **المسار:** مجلد المشروع الرئيسي.
* **التقنيات:** React 18, TypeScript, Vite, Tailwind CSS, Electron.
* **المسارات الرئيسية:**
  - `http://localhost:4189/`: مركز الفروع الموحد والـ Dashboard الرئيسي.
  - `http://localhost:4189/#/reservations`: شاشة إدارة الحجوزات، كراسي الصالون، وإعدادات ساعات العمل والإجازات.
  - `http://localhost:4189/#/create_invoice`: إنشاء الفواتير وإجراءات الكاشير السريعة.

### 2. بوابة حجز المواعيد للعملاء والموقع الإلكتروني الجديد (Flare One Web App & PWA)
* **المسار الأساسي ومصدر الكود:** `website/` (كود المصدر بالكامل React 19 + TypeScript + Vite + Tailwind v4 + Motion + Express Backend `server.ts`).
* **مسار الحزمة الإنتاجية المدمجة:** `web_app/` (تم بناؤها وتوزيعها تلقائياً).
* **الرابط المباشر في بيئة التطوير:**
  - عبر سيرفر الكاشير: `http://localhost:4189/web_app/` (مع تمرير طلبات `/api/*` تلقائياً عبر Proxy إلى منفذ `3000`).
  - أو تشغيل سيرفر الويب المستقل: `cd website && npm run dev` على المنفذ `3000` (`http://localhost:3000/`).
* **المميزات:**
  - واجهة فاخرة معتمدة لحجز المواعيد بخطوات ذكية وسلسة (الفرع -> المصفف -> الموعد -> التأكيد).
  - لا يوجد خيار "أول حلاق متاح" نهائياً؛ الاختيار محصور في الحلاقين الفعليين بالصالون مع بيان الحلاقين الذين في إجازة.
  - حسابات العملاء، تسجيل الدخول ومتابعة الحجوزات السابقة والإشعارات الفورية.
  - أمان معزز ومحكم عبر `server.ts` لمنع تسريب مفاتيح قاعدة البيانات، مع دعم الحفظ السحابي الآمن في Supabase (`reservations` و `customers` برمز `__sys_res_*`).
  - حزم التوزيع: مضغوطة ومحدثة تلقائياً في `web_app.zip` و `android_app/web_app.zip`.

### 3. خادم المزامنة المحلي (Local Python Microservice)
* **المسار:** `server/` (`main.py`, `config.py`, `emailer.py`).
* **التقنيات:** Python FastAPI / SQLite على المنفذ `8087`.
* **الوظيفة:** النسخ الاحتياطي المحلي، وإرسال التقارير التلقائية عبر البريد الإلكتروني.

### 4. تطبيق الموبايل (Flutter Cross-Platform)
* **المسار:** `flutter_app/`.
* **التقنيات:** Flutter 3, Dart. يعمل على Android و iOS.
* **الوظيفة:** لوحة تحكم للمدير لمتابعة الفروع ومبيعات اليوم ولحظة بلحظة، وبوابة حجز للعملاء.

---

## 📁 4. خريطة الملفات الحيوية (Key Files Reference)

| الملف | الوظيفة |
| :--- | :--- |
| `context/AppContext.tsx` | إدارة الحالة العامة، المزامنة الدورية كل 20 ثانية للحجوزات، اشتراك سوبابيز Realtime، رنين التنبيه الصوتي `playChime`، وصلاحيات المستخدمين. |
| `pages/ReservationsPage.tsx` | صفحة الحجوزات الكاملة: تبديل العرض بين (جدول المواعيد) و (مخطط كراسي الصالون)، نافذة إعدادات مواعيد الحجز والإجازات والعطلات، تذكرة VIP الحرارية (80mm)، رسائل واتساب التلقائية، وزر تحويل الحجز لفاتورة كاشير. |
| `pages/DashboardPage.tsx` | لوحة تحكم الفرع: المؤشرات المالية، ودجت حجوزات اليوم بصيغة الموعد الموحدة (`12:00 \| PM` بالأعلى والتاريخ بالأسفل) ورقم الهاتف بدلاً من الخدمة. |
| `pages/CreateInvoicePage.tsx` | شاشة إنشاء الفاتورة وقراءة الحجز المعلق تلقائياً من `sessionStorage` (`pending_pos_reservation`). |
| `components/AdminBranchSelectionScreen.tsx` | شاشة مركز الفروع الموحد والتقارير المجمعة. |
| `components/PatcherModal.tsx` | نافذة الباتشر لتوليد وتفعيل تراخيص الأجهزة. |
| `lib/supabaseSync.ts` | دوال الاتصال والمزامنة السحابية: الحجوزات، الموظفين، الفروع، والفواتير. |
| `lib/thermalPrinter.ts` | محرك طباعة الإيصالات الحرارية (ESC/POS 80mm). |
| `lib/logoData.ts` | الشعار الرسمي Base64 الموحد للنظام. |
| `web_app/index.html` | بوابة الويب PWA المستقلة لحجز المواعيد. |

---

## 🛠️ 5. أوامر التشغيل والبناء (Commands Quick Reference)

* **تشغيل خادم التطوير (Port 4189):**
  ```powershell
  npm run dev
  ```
* **فحص أنواع TypeScript بدون أخطاء:**
  ```powershell
  npx tsc --noEmit
  ```
* **بناء نسخة الإنتاج:**
  ```powershell
  npm run build
  ```
* **تشغيل تطبيق Electron المكتبي:**
  ```powershell
  npm run electron
  ```
* **تحديث حزم الويب وأندرويد بعد أي تعديل في `web_app/`:**
  ```powershell
  powershell -Command "Compress-Archive -Path 'web_app/*' -DestinationPath 'web_app.zip' -Force; Copy-Item 'web_app.zip' 'android_app/web_app.zip' -Force"
  ```

---

## ⚠️ 6. قواعد هامة لأي AI Agent معدّل (Rules & Commitments)
1. **اسم النظام:** **فلير وان (Flare One)** فقط، وعدم العودة لأي أسماء قديمة.
2. **صيغة الموعد:** الوقت بالأعلى `12:00 | PM` والتاريخ بالأسفل `1/1/2027` في كافة واجهات الحجوزات والودجات.
3. **أمان البيانات:** دائماً استخدم المعالجة الآمنة للأسماء وأرقام الهواتف:
   ```ts
   const rawName = (r?.customerName || (r as any)?.customer_name || '').trim();
   const pMatch = rawName ? rawName.match(/\(([^)]+)\)/) : null;
   ```
4. **الحفاظ على المزامنة السحابية:** أي حجز جديد أو تعديل في الإجازات وساعات العمل يجب أن يتم رفعه وتعميمه عبر Supabase لضمان وصوله لجميع الأجهزة والعملاء لحظياً.
