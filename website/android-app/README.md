# Flare One — ربط الموقع مع تطبيق أندرويد (Android / Flutter) وسيستم الكاشير

هذا الدليل يوضح كيفية تشغيل وربط منظومة **Flare One** بالكامل بين:
1. **تطبيق الويب (PWA)** على أجهزة iPhone و Android والكمبيوتر.
2. **تطبيق أندرويد (Capacitor APK / Flutter WebView)**.
3. **سيستم الكاشير المكتبي** وقاعدة بيانات **Supabase**.

---

## 1) نقاط الربط الجاهزة على السيرفر (API & Handshake)
- **فحص الجاهزية:** `GET /api/health`
- **إعدادات التطبيق والفروع والحلاقين والمواعيد:** `GET /api/app/config`
- **توافق مسار الكاشير وتطبيقات الويب:** `/web_app/` (يعيد التوجيه تلقائياً إلى واجهة Flare One الرئيسية مع الحفاظ على معاملات الرابط).
- **تنسيق المواعيد المعتمد:** الوقت بالأعلى `12:00 | PM` والتاريخ بالأسفل `1/1/2027` باتجاه `LTR` مضبوط.

---

## 2) إعداد المفاتيح بأمان (Settings → Secrets)
لا تكتب أي مفاتيح سرية داخل الكود. أضف المتغيرات التالية في إعدادات البيئة (`Settings -> Secrets` أو `.env` على السيرفر فقط):
- `SUPABASE_URL` و `SUPABASE_KEY`
- `ADMIN_PASSCODE` و `DEVELOPER_PASSCODE` و `DEVELOPER_PASSCODE_BACKUP`
- `SESSION_SECRET` و `SYSTEM_SALT`

---

## 3) بناء ومزامنة تطبيق أندرويد (Windows / Linux بدون Mac)
1. من المجلد الرئيسي للمشروع:
   ```bash
   npm install
   npm run build
   ```
2. داخل مجلد `android-app`:
   ```bash
   cd android-app
   npm install
   npm run android:init
   npm run android:sync-all
   ```
3. افتح المشروع في Android Studio واستخرج ملف `.apk` أو `.aab`:
   ```bash
   npm run android:open
   ```

> **ربط Flutter WebView أو الكاشير المحلي:** وجّه عنوان WebView في تطبيق Flutter إلى الرابط المنشور للموقع (`server.url` الموجود في `capacitor.config.json`) أو إلى `/web_app/`؛ سيقرأ التطبيق مباشرةً نفس بيانات Supabase والفروع والحلاقين الفعليين والإشعارات والحجوزات لحظياً.
