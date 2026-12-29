// Shared domain helpers for Al-Afaq Real Estate (used by both public site and admin console)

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

// Terms that should never leak into public status/title fields
export const INTERNAL_LEAK_PATTERNS = [/تقرير\s+سالم/i, /بانتظار\s+تقرير/i, /ملاحظة\s+داخلية/i];

/**
 * Normalize Arabic and Latin text for forgiving search matching.
 */
export function normalizeArabic(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // diacritics
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();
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
 * Generate the next sequential ALF-XXX code from existing listings.
 */
export function generateNextCode(listings) {
  let maxNum = 0;
  for (const item of listings || []) {
    const match = String(item.code || '').match(/^ALF-(\d+)$/i);
    if (match) {
      maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
  }
  return `ALF-${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Validate a single listing object and return { errors: [], warnings: [] }.
 */
export function validateListing(item) {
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
