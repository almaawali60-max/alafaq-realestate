# دليل تشغيل وإدارة الموقع للوكلاء (AGENTS.md)

هذا الدليل مخصص **لوكلاء الذكاء الاصطناعي (AI Agents)** و**فريق التشغيل والوسطاء** لضمان إدارة موقع **الآفاق العقارية** بأمان وسهولة دون كسر التصميم أو تسريب ملاحظات داخلية للعملاء.

---

## القواعد الذهبية (مهمة جداً)

1. **لا تعدّل `index.html` لإضافة أو تعديل العروض أبداً.**
   الموقع يقرأ جميع العروض تلقائياً من [`data/listings.json`](data/listings.json) وإعدادات الشركة من [`data/site.json`](data/site.json).
2. **افصل دائماً بين البيانات العامة والملاحظات الداخلية:**
   - الحالات العامة المسموحة في حقل `status` هي فقط: `"متاحة"`, `"تحت المعاينة"`, `"محجوزة"`, `"مباعة"`.
   - أي ملاحظة إدارية داخلية (مثل `"بانتظار تقرير سالم"`, رقم المالك، ملاحظات الكروكي) تُكتب حصراً في حقل `internalNotes` — هذا الحقل **لا يظهر للعملاء أبداً** ويظهر فقط في `admin.html` وأداة سطر الأوامر.
3. **لا تحسب سعر المتر يدوياً ولا تعدّل جدول دليل الأسعار يدوياً:**
   يُحسب سعر المتر وجدول «دليل سعر المتر» تلقائياً من `priceOmr` و`areaSqm`.
4. **شغّل الفحص قبل كل نشر أو Commit:**
   ```bash
   node scripts/validate.mjs
   ```

---

## طريقة العمل لوكلاء الذكاء الاصطناعي (CLI)

استخدم الأداة المدمجة `scripts/manage.mjs` (تعمل بـ Node.js بدون أي مكتبات خارجية):

### عرض العروض أو الإحصائيات
```bash
node scripts/manage.mjs stats
node scripts/manage.mjs list
node scripts/manage.mjs list --region "العامرات"
node scripts/manage.mjs list --warnings
```

### إضافة عرض جديد (يولّد كود ALF-XXX تلقائياً)
```bash
node scripts/manage.mjs add \
  --title "مدينة النهضة مربع 17 قطعة 2050" \
  --region "العامرات" \
  --subarea "مدينة النهضة - مربع 17" \
  --plot "2050" \
  --type "أرض سكنية" \
  --area 600 \
  --price 12500 \
  --status "متاحة" \
  --features "كونر,شارع قار" \
  --notes "ملاحظة داخلية للوكيل فقط"
```

### تحديث عرض موجود
```bash
node scripts/manage.mjs update ALF-030 --area 600 --notes ""
node scripts/manage.mjs status ALF-004 "متاحة"
node scripts/manage.mjs sold ALF-002
node scripts/manage.mjs hide ALF-005
node scripts/manage.mjs publish ALF-005
```

### التحقق قبل الدفع (Commit / Push)
```bash
node scripts/validate.mjs
```
سيقوم GitHub Actions (`.github/workflows/validate.yml`) أيضاً بتشغيل هذا الفحص تلقائياً عند كل دفع أو طلب دمج (PR).

---

## طريقة العمل للوكلاء البشريين (بوابة الويب)

1. افتح صفحة **`admin.html`** (مباشرة عبر GitHub Pages: `https://almaawali60-max.github.io/alafaq-realestate/admin.html`).
2. أضف أو عدّل أو أخفِ العروض، وراجع العروض التي عليها تنبيهات جودة بيانات.
3. انشر التحديث بإحدى طريقتين:
   - **النشر المباشر بضغطة زر:** أدخل GitHub Personal Access Token (بصلاحية `Contents: Read & Write` على هذا المستودع) في قسم النشر أسفل الصفحة واضغط «نشر التعديلات الآن إلى GitHub».
   - **التنزيل اليدوي:** اضغط «تنزيل `listings.json`» واستبدله داخل مجلد `data/` في المستودع.

---

## هيكل الملفات

- `index.html` — واجهة العملاء (تقرأ البيانات من `data/`).
- `admin.html` — بوابة إدارة العروض للوكلاء والفريق.
- `data/listings.json` — المصدر الوحيد لجميع العروض العقارية.
- `data/site.json` — بيانات التواصل والهوية وإعدادات المستودع.
- `assets/js/shared.js` — دوال التطبيع العربي، حساب سعر المتر، روابط واتساب، والتحقق.
- `assets/js/app.js` — منطق واجهة العملاء.
- `assets/js/admin.js` — منطق بوابة الإدارة والنشر المباشر.
- `scripts/manage.mjs` — أداة سطر الأوامر للوكلاء.
- `scripts/validate.mjs` — أداة التحقق الآلي من سلامة البيانات.
