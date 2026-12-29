# منطق ودليل عمل الوكلاء الاصطناعيين — الآفاق العقارية (AGENTS.md)

يحدّد هذا الملف **منطق التشغيل الكامل** لوكلاء الذكاء الاصطناعي (AI Agents) وفريق العمل لإدارة موقع **الآفاق العقارية** وتحديث المعلومات العقارية، رصد العروض الخارجية (من المالك فقط)، واستقطاب العملاء المحتملين بأمان تام.

---

## 1. منظومة الوكلاء الأربعة (Agent Roles)

| الوكيل | المسؤولية الأساسية | الملفات المسموح بتعديلها |
|---|---|---|
| **وكيل العروض الخارجية (`agent-sourcing`)** | البحث عن عروض عقارية خارجية **بشرط أن تكون من المالك مباشرة فقط**، إضافتها للموقع، وحفظ رابط وطريقة الوصول للإعلان الرئيسي في السجل الداخلي. | `data/listings.json` + `data/internal/sourcing.json` |
| **وكيل استقطاب العملاء (`agent-leads`)** | البحث عن عملاء محتملين يطلبون أراضٍ أو عقارات عبر إنستغرام وإكس وفيسبوك والمنصات العقارية، تسجيلهم ومطابقتهم تلقائياً مع العروض المتاحة. | `data/internal/leads.json` |
| **وكيل المعلومات العقارية (`agent-market`)** | تحديث نبض السوق العقاري العُماني، مؤشرات أسعار المتر، ونصائح المشتري دورياً. | `data/market-insights.json` |
| **وكيل التدقيق والنشر (`agent-qa`)** | تشغيل `node scripts/validate.mjs` قبل كل نشر، التحقق من عدم تكرار الأكواد، التأكد من شرط (من المالك فقط)، ومنع تسرب بيانات المصادر أو العملاء إلى الواجهة العامة. | `data/internal/agent-tasks.json` + التحقق الآلي |

---

## 2. القواعد الإلزامية (غير قابلة للاستثناء)

1. **لا تعدّل `index.html` لإضافة أو تعديل العروض أو المعلومات العقارية أبداً.**
   الموقع يقرأ تلقائياً من ملفات `data/`.
2. **شرط العروض الخارجية — من المالك مباشرة فقط (`ownerDirect: true`):**
   - يُمنع منعاً باتاً إضافة أي عرض خارجي من مكتب عقاري أو وسيط أو سمسار.
   - يجب حفظ **رابط الإعلان الرئيسي (`originalAdUrl`)** و**طريقة الوصول لصاحب الإعلان (`contactMethod`)** و**دليل أنه المالك (`ownerVerificationEvidence`)** داخل `data/internal/sourcing.json`.
   - **لا تُعرض بيانات الإعلان الخارجي أو وسيلة التواصل مع المالك للعملاء أبداً في `index.html`**؛ يظهر للعميل فقط كود الآفاق (`ALF-XXX`) وزر واتساب الشركة.
3. **فصل العروض بوضوح:**
   - عروض الشركة المباشرة تحمل `origin: "company"`.
   - العروض الخارجية الموثقة من المالك تحمل `origin: "external_owner"`.
   - وتُفصل تلقائياً في الموقع حسب التصنيف (`أراضٍ سكنية`، `سكني تجاري`، `شقق وفيلات ومبانٍ`، `استراحات`).
4. **عزل الملاحظات الداخلية وبيانات العملاء:**
   - الحالات العامة المسموحة في `status` هي فقط: `"متاحة"`, `"تحت المعاينة"`, `"محجوزة"`, `"مباعة"`.
   - أي ملاحظات داخلية تُكتب في `internalNotes` فقط.
   - سجل العملاء المحتملين يُحفظ حصراً في `data/internal/leads.json` ولا يُحمل في الموقع العام.
5. **الفحص الإلزامي قبل كل Commit / Push:**
   ```bash
   node scripts/validate.mjs
   ```

---

## 3. أوامر سطر الأوامر للوكلاء الاصطناعيين (`scripts/manage.mjs`)

### أ) إضافة عرض خارجي موثق من المالك مباشرة (مع حفظ رابط الإعلان الرئيسي)
```bash
node scripts/manage.mjs add-external \
  --title "مدينة النهضة مربع 17 قطعة 2050" \
  --region "العامرات" \
  --subarea "مدينة النهضة - مربع 17" \
  --plot "2050" \
  --type "أرض سكنية" \
  --area 600 \
  --price 11500 \
  --owner-direct \
  --ad-url "https://example.com/ad/12345" \
  --platform "إنستغرام" \
  --contact "رسائل الحساب @owner_handle" \
  --evidence "نص الإعلان يوضح: من المالك مباشرة بدون وسطاء" \
  --agent "وكيل العروض الخارجية"
```

### ب) إضافة عرض مباشر للشركة أو تحديث عرض موجود
```bash
node scripts/manage.mjs add --title "..." --region "العامرات" --area 600 --price 12000
node scripts/manage.mjs update ALF-030 --area 600 --notes ""
node scripts/manage.mjs status ALF-004 "متاحة"
node scripts/manage.mjs sold ALF-002
node scripts/manage.mjs hide ALF-005
```

### ج) مهمات البحث عن عملاء محتملين ومطابقتهم مع العروض
```bash
node scripts/manage.mjs lead-add \
  --name "حساب باحث عن أرض بالعامرات" \
  --region "العامرات" \
  --type "أرض سكنية" \
  --budget 10000 \
  --platform "إنستغرام" \
  --url "https://instagram.com/p/..." \
  --req "يبحث عن أرض 600 متر كونر" \
  --agent "وكيل استقطاب العملاء"

node scripts/manage.mjs lead-list
node scripts/manage.mjs lead-match LEAD-001
```

### د) تحديث المعلومات العقارية ونبض السوق
```bash
node scripts/manage.mjs pulse-set "نبض السوق العقاري المحدث..."
node scripts/manage.mjs insight-add \
  --title "تحديث أسعار أراضي الحشية" \
  --region "العامرات" \
  --tag "تحديث أسعار" \
  --summary "ملخص التحرك السعري..."
```

### هـ) ربط حسابات الشركة (إنستغرام، إكس/تويتر، فيسبوك)
```bash
node scripts/manage.mjs social-set instagram --url "https://instagram.com/alafaq_realest" --handle "@alafaq_realest" --enabled true
node scripts/manage.mjs social-set twitter --url "https://x.com/YOUR_HANDLE" --handle "@YOUR_HANDLE" --enabled true
node scripts/manage.mjs social-set facebook --url "https://facebook.com/YOUR_PAGE" --handle "الآفاق العقارية" --enabled true
```

### و) متابعة مهام الوكلاء والإحصائيات
```bash
node scripts/manage.mjs task-list
node scripts/manage.mjs stats
node scripts/validate.mjs
```

---

## 4. بوابة الإدارة البشرية (`admin.html`)

افتح `https://almaawali60-max.github.io/alafaq-realestate/admin.html` لإدارة العروض، ومراجعة روابط الإعلانات الخارجية للملاك، ومتابعة العملاء المحتملين والمطابقات التلقائية، وإسناد مهام جديدة للوكلاء، وربط حسابات إنستغرام وإكس وفيسبوك، والنشر المباشر إلى GitHub Pages بضغطة زر.
