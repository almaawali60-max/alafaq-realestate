// Shared domain helpers for Al-Afaq Real Estate (public storefront, admin console, and CLI agents)

export const ALLOWED_STATUSES = ['متاحة', 'تحت المعاينة', 'محجوزة', 'مباعة'];
export const ALLOWED_TYPES = [
  'أرض سكنية',
  'سكني تجاري',
  'شقة',
  'استراحة',
  'فيلا',
  'مبنى',
  'أخرى',
];

export const LISTING_ORIGINS = {
  company: 'عرض مباشر من الآفاق',
  external_owner: 'عرض خارجي من المالك',
};

export const LISTING_CATEGORIES = [
  { id: 'all', label: 'جميع العروض' },
  { id: 'residential_land', label: 'أراضٍ سكنية' },
  { id: 'commercial', label: 'سكني تجاري' },
  { id: 'apartments', label: 'شقق وفيلات ومبانٍ' },
  { id: 'resorts', label: 'استراحات' },
];

export const LEAD_STATUSES = ['جديد', 'تم التواصل', 'مهتم', 'تحويل لمعاينة', 'مغلق'];

export const COMMON_REGIONS = [
  'العامرات',
  'السيب',
  'بوشر',
  'مطرح',
  'بركاء',
  'بدبد',
  'السويق',
  'صحار',
  'نزوى',
  'أخرى',
  'غير محددة',
];

// Terms that must never leak into public status/title fields
export const INTERNAL_LEAK_PATTERNS = [/تقرير\s+سالم/i, /بانتظار\s+تقرير/i, /ملاحظة\s+داخلية/i];

// Keywords that indicate a broker/intermediary instead of a direct owner
export const BROKER_KEYWORDS = ['مكتب عقاري', 'وسيط', 'سمسار', 'طرف مباشر', 'عمولة مكتب', 'مباشر من الوكيل'];

/**
 * Normalize Arabic and Latin text for forgiving search matching.
 */
export function normalizeArabic(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classify a listing into a clean display category for offer separation.
 */
export function getListingCategory(item) {
  const type = String(item?.type || '');
  if (type === 'سكني تجاري') return 'commercial';
  if (type === 'استراحة') return 'resorts';
  if (type === 'شقة' || type === 'فيلا' || type === 'مبنى') return 'apartments';
  return 'residential_land';
}

export function getOriginLabel(origin) {
  return LISTING_ORIGINS[origin] || LISTING_ORIGINS.company;
}

/**
 * Calculate price per square meter rounded to 1 decimal place.
 */
export function calcPricePerSqm(priceOmr, areaSqm) {
  const price = Number(priceOmr);
  const area = Number(areaSqm);
  if (!Number.isFinite(price) || !Number.isFinite(area) || price <= 0 || area <= 0) {
    return null;
  }
  return Math.round((price / area) * 10) / 10;
}

export function formatNumber(value, decimals = 0) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) {
    return '—';
  }
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value));
}

export function formatPrice(priceOmr, currency = 'ر.ع') {
  if (!Number.isFinite(Number(priceOmr)) || Number(priceOmr) <= 0) return 'عند التواصل';
  return `${formatNumber(priceOmr, 0)} ${currency}`;
}

export function formatPricePerSqm(priceOmr, areaSqm, currency = 'ر.ع') {
  const ppm = calcPricePerSqm(priceOmr, areaSqm);
  if (ppm === null) return null;
  return `${formatNumber(ppm, 1)} ${currency}/م²`;
}

/**
 * Build a properly URL-encoded WhatsApp click-to-chat link.
 */
export function buildWhatsAppUrl(phoneNumber, message) {
  const cleanPhone = String(phoneNumber || '').replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(message || '');
  return `https://wa.me/${cleanPhone}?text=${encoded}`;
}

/**
 * Escape HTML entities to prevent XSS when rendering JSON fields.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Compute automatic price-per-meter summary grouped by subArea (or region fallback).
 */
export function buildPriceGuide(listings) {
  const groups = new Map();

  for (const item of listings) {
    if (item.published === false) continue;
    if (item.status === 'مباعة') continue;
    const ppm = calcPricePerSqm(item.priceOmr, item.areaSqm);
    if (ppm === null) continue;

    const areaLabel =
      item.subArea && item.subArea !== 'غير محددة'
        ? item.subArea
        : item.region && item.region !== 'غير محددة'
          ? item.region
          : null;
    if (!areaLabel) continue;

    if (!groups.has(areaLabel)) {
      groups.set(areaLabel, {
        area: areaLabel,
        region: item.region || '',
        type: item.type || 'أرض سكنية',
        items: [],
      });
    }
    groups.get(areaLabel).items.push({ ...item, ppm });
  }

  return Array.from(groups.values())
    .map((group) => {
      const ppms = group.items.map((i) => i.ppm);
      const min = Math.min(...ppms);
      const max = Math.max(...ppms);
      const avg = Math.round((ppms.reduce((a, b) => a + b, 0) / ppms.length) * 10) / 10;
      const sampleCodes = group.items.map((i) => i.code);
      return {
        area: group.area,
        region: group.region,
        count: group.items.length,
        minPpm: min,
        avgPpm: avg,
        maxPpm: max,
        sampleCodes,
      };
    })
    .sort((a, b) => b.count - a.count || a.avgPpm - b.avgPpm);
}

/**
 * Generate the next sequential ALF-XXX / LEAD-XXX / INS-XXX / TASK-XXX code.
 */
export function generateNextId(items, prefix = 'ALF', field = 'code') {
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxNum = 0;
  for (const item of items || []) {
    const match = String(item?.[field] || '').match(regex);
    if (match) {
      maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateNextCode(listings) {
  return generateNextId(listings, 'ALF', 'code');
}

/**
 * Automatically match a potential customer lead against active listings.
 */
export function matchListingsForLead(lead, listings, limit = 3) {
  if (!lead || !Array.isArray(listings)) return [];
  const reqRegion = normalizeArabic(lead.requestedRegion);
  const reqType = normalizeArabic(lead.requestedType);
  const budget = Number(lead.budgetOmr) || 0;

  return listings
    .filter((item) => item.published !== false && item.status !== 'مباعة')
    .map((item) => {
      let score = 0;
      const regionHay = normalizeArabic(`${item.region} ${item.subArea} ${item.title}`);
      if (reqRegion && regionHay.includes(reqRegion)) score += 45;
      if (reqType && normalizeArabic(item.type) === reqType) score += 25;
      if (budget > 0 && Number(item.priceOmr) > 0) {
        const diffRatio = (Number(item.priceOmr) - budget) / budget;
        if (diffRatio <= 0) score += 30;
        else if (diffRatio <= 0.15) score += 18;
        else if (diffRatio <= 0.3) score += 5;
        else score -= 20;
      }
      if (item.status === 'متاحة') score += 10;
      return { item, score };
    })
    .filter((entry) => entry.score >= 45)
    .sort((a, b) => b.score - a.score || (a.item.priceOmr || 0) - (b.item.priceOmr || 0))
    .slice(0, limit)
    .map((entry) => entry.item);
}

/**
 * Validate a single listing object and return { errors: [], warnings: [] }.
 */
export function validateListing(item, sourcingMap = null) {
  const errors = [];
  const warnings = [];

  if (!item || typeof item !== 'object') {
    return { errors: ['عنصر غير صالح'], warnings };
  }

  if (!item.code || !/^ALF-\d{3,}$/i.test(String(item.code).trim())) {
    errors.push('الكود يجب أن يكون بالصيغة ALF-XXX (مثل ALF-037)');
  }
  if (!item.title || String(item.title).trim().length < 3) {
    errors.push('العنوان مطلوب (3 أحرف على الأقل)');
  }
  if (!Number.isFinite(Number(item.priceOmr)) || Number(item.priceOmr) <= 0) {
    errors.push('السعر بالريال العماني يجب أن يكون رقماً أكبر من صفر');
  }
  if (!ALLOWED_STATUSES.includes(item.status)) {
    errors.push(`الحالة غير معتمدة (${item.status}). القيم المسموحة: ${ALLOWED_STATUSES.join('، ')}`);
  }
  if (item.type && !ALLOWED_TYPES.includes(item.type)) {
    errors.push(`نوع العقار غير معتمد (${item.type})`);
  }

  const origin = item.origin || 'company';
  if (!Object.prototype.hasOwnProperty.call(LISTING_ORIGINS, origin)) {
    errors.push(`مصدر العرض غير معتمد (${origin}). القيم المسموحة: company أو external_owner`);
  }

  // Enforce direct-from-owner rule for external listings
  if (origin === 'external_owner') {
    if (item.ownerDirect !== true) {
      errors.push('العروض الخارجية يُشترط فيها أن تكون من المالك مباشرة (ownerDirect: true)');
    }
    const textToInspect = normalizeArabic(`${item.title || ''} ${(item.features || []).join(' ')}`);
    for (const kw of BROKER_KEYWORDS) {
      if (textToInspect.includes(normalizeArabic(kw))) {
        errors.push(`تم رفض العرض الخارجي لاحتوائه على مؤشر وساطة (${kw}) — يُقبل المالك المباشر فقط`);
      }
    }
    if (sourcingMap) {
      const rec = sourcingMap.get(String(item.code || '').toUpperCase());
      if (!rec) {
        errors.push('العرض الخارجي يجب أن يرتبط بسجل وصول للإعلان الرئيسي داخل data/internal/sourcing.json');
      } else {
        if (!rec.originalAdUrl || !/^https?:\/\//i.test(rec.originalAdUrl)) {
          errors.push('يجب حفظ رابط الإعلان الرئيسي (originalAdUrl) بصيغة http/https في سجل المصادر');
        }
        if (rec.ownerDirectConfirmed !== true) {
          errors.push('يجب تأكيد أن الإعلان من المالك مباشرة (ownerDirectConfirmed: true) في سجل المصادر');
        }
      }
    }
  }

  // Check for leaked internal notes in public fields
  const publicText = `${item.title || ''} ${item.status || ''} ${(item.features || []).join(' ')}`;
  for (const pattern of INTERNAL_LEAK_PATTERNS) {
    if (pattern.test(publicText)) {
      errors.push('تم رصد ملاحظة داخلية في الحقول العامة — انقلها إلى حقل الملاحظات الداخلية (internalNotes)');
    }
  }

  // Non-blocking quality warnings
  if (!item.areaSqm || Number(item.areaSqm) <= 0) {
    warnings.push('المساحة بالمتر غير محددة (لن يُحسب سعر المتر)');
  }
  if (!item.region || item.region === 'غير محددة') {
    warnings.push('الولاية/المنطقة غير محددة');
  }
  if (!item.subArea || item.subArea === 'غير محددة') {
    warnings.push('المربع/المرحلة غير محددة');
  }

  return { errors, warnings };
}
