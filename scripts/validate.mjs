#!/usr/bin/env node
/**
 * Automated validator for Al-Afaq Real Estate data files.
 * Run: node scripts/validate.mjs [--strict]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateListing } from '../assets/js/shared.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const strictMode = process.argv.includes('--strict');

const errors = [];
const warnings = [];

function readJson(relPath) {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) {
    errors.push(`الملف المطلوب غير موجود: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    errors.push(`صيغة JSON غير صالحة في ${relPath}: ${err.message}`);
    return null;
  }
}

// 1. Validate site.json
const site = readJson('data/site.json');
if (site) {
  if (!site.brandName) errors.push('data/site.json: حقل brandName مطلوب');
  if (!site.whatsapp?.primary || !/^\d{8,15}$/.test(String(site.whatsapp.primary))) {
    errors.push('data/site.json: رقم whatsapp.primary غير صالح (يجب أن يكون أرقاماً فقط مثل 96898088899)');
  }
  if (!Array.isArray(site.phones) || site.phones.length === 0) {
    warnings.push('data/site.json: لم يتم تعريف أرقام هواتف في phones');
  }
}

// 2. Validate listings.json
const listingsDoc = readJson('data/listings.json');
if (listingsDoc) {
  if (!Array.isArray(listingsDoc.listings)) {
    errors.push('data/listings.json: يجب أن يحتوي على مصفوفة listings');
  } else {
    const seenCodes = new Set();

    for (const [index, item] of listingsDoc.listings.entries()) {
      const label = item?.code || `عنصر #${index + 1}`;
      const res = validateListing(item);

      for (const err of res.errors) {
        errors.push(`[${label}] ${err}`);
      }
      for (const warn of res.warnings) {
        warnings.push(`[${label}] ${warn}`);
      }

      if (item?.code) {
        const normalizedCode = String(item.code).trim().toUpperCase();
        if (seenCodes.has(normalizedCode)) {
          errors.push(`[${label}] كود العرض مكرر`);
        }
        seenCodes.add(normalizedCode);
      }
    }
  }
}

// Print report
const count = listingsDoc?.listings?.length ?? 0;
console.log(`\n=== فحص بيانات الآفاق العقارية (${count} عرض) ===`);

if (warnings.length > 0) {
  console.log(`\nتنبيهات جودة البيانات (${warnings.length}):`);
  for (const w of warnings) console.log(`  [تنبيه] ${w}`);
}

if (errors.length > 0) {
  console.error(`\nأخطاء حرجة (${errors.length}):`);
  for (const e of errors) console.error(`  [خطأ] ${e}`);
  process.exit(1);
}

if (strictMode && warnings.length > 0) {
  console.error('\nفشل الفحص الصارم (--strict) لوجود تنبيهات جودة غير مكتملة.');
  process.exit(1);
}

console.log('\nالنتيجة: البيانات صالحة وجاهزة للنشر.');
process.exit(0);
