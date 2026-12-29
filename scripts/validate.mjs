#!/usr/bin/env node
/**
 * Automated validator for Al-Afaq Real Estate public & internal agent data files.
 * Run: node scripts/validate.mjs [--strict]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEAD_STATUSES, validateListing } from '../assets/js/shared.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const strictMode = process.argv.includes('--strict');

const errors = [];
const warnings = [];

function readJson(relPath, required = true) {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) {
    if (required) errors.push(`الملف المطلوب غير موجود: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    errors.push(`صيغة JSON غير صالحة في ${relPath}: ${err.message}`);
    return null;
  }
}

// 1. site.json
const site = readJson('data/site.json');
if (site) {
  if (!site.brandName) errors.push('data/site.json: حقل brandName مطلوب');
  if (!site.whatsapp?.primary || !/^\d{8,15}$/.test(String(site.whatsapp.primary))) {
    errors.push('data/site.json: رقم whatsapp.primary غير صالح');
  }
  if (site.social) {
    for (const key of ['instagram', 'twitter', 'facebook']) {
      const ch = site.social[key];
      if (ch?.enabled && (!ch.url || !/^https?:\/\//i.test(ch.url))) {
        errors.push(`data/site.json: حساب ${key} مفعّل ولكن الرابط غير صالح`);
      }
    }
  }
}

// 2. internal/sourcing.json
const sourcingDoc = readJson('data/internal/sourcing.json');
const sourcingMap = new Map();
if (sourcingDoc) {
  if (!Array.isArray(sourcingDoc.records)) {
    errors.push('data/internal/sourcing.json: يجب أن يحتوي على مصفوفة records');
  } else {
    for (const rec of sourcingDoc.records) {
      if (!rec?.code) {
        errors.push('data/internal/sourcing.json: سجل بدون كود عرض');
        continue;
      }
      sourcingMap.set(String(rec.code).toUpperCase(), rec);
      if (!rec.originalAdUrl || !/^https?:\/\//i.test(rec.originalAdUrl)) {
        errors.push(`[sourcing:${rec.code}] يجب حفظ رابط الإعلان الرئيسي بصيغة http/https`);
      }
      if (rec.ownerDirectConfirmed !== true) {
        errors.push(`[sourcing:${rec.code}] يجب تأكيد أن الإعلان من المالك مباشرة (ownerDirectConfirmed: true)`);
      }
    }
  }
}

// 3. listings.json
const listingsDoc = readJson('data/listings.json');
if (listingsDoc) {
  if (!Array.isArray(listingsDoc.listings)) {
    errors.push('data/listings.json: يجب أن يحتوي على مصفوفة listings');
  } else {
    const seenCodes = new Set();
    for (const [index, item] of listingsDoc.listings.entries()) {
      const label = item?.code || `عنصر #${index + 1}`;
      const res = validateListing(item, sourcingMap);
      for (const err of res.errors) errors.push(`[${label}] ${err}`);
      for (const warn of res.warnings) warnings.push(`[${label}] ${warn}`);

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

// 4. market-insights.json
const insightsDoc = readJson('data/market-insights.json');
if (insightsDoc && !Array.isArray(insightsDoc.insights)) {
  errors.push('data/market-insights.json: يجب أن يحتوي على مصفوفة insights');
}

// 5. internal/leads.json
const leadsDoc = readJson('data/internal/leads.json');
if (leadsDoc) {
  if (!Array.isArray(leadsDoc.leads)) {
    errors.push('data/internal/leads.json: يجب أن يحتوي على مصفوفة leads');
  } else {
    for (const lead of leadsDoc.leads) {
      if (!lead.id || !lead.name) errors.push('data/internal/leads.json: سجل عميل ينقصه المعرف أو الاسم');
      if (lead.status && !LEAD_STATUSES.includes(lead.status)) {
        errors.push(`[lead:${lead.id}] حالة غير معتمدة: ${lead.status}`);
      }
    }
  }
}

// 6. internal/agent-tasks.json
const tasksDoc = readJson('data/internal/agent-tasks.json');
if (tasksDoc && (!Array.isArray(tasksDoc.agents) || !Array.isArray(tasksDoc.tasks))) {
  errors.push('data/internal/agent-tasks.json: يجب أن يحتوي على مصفوفتي agents وtasks');
}

const listingCount = listingsDoc?.listings?.length ?? 0;
const leadCount = leadsDoc?.leads?.length ?? 0;
const taskCount = tasksDoc?.tasks?.length ?? 0;
const insightCount = insightsDoc?.insights?.length ?? 0;

console.log(
  `\n=== فحص بيانات الآفاق العقارية (عروض: ${listingCount} | مصادر خارجية: ${sourcingMap.size} | عملاء: ${leadCount} | مهام: ${taskCount} | معلومات عقارية: ${insightCount}) ===`
);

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

console.log('\nالنتيجة: جميع ملفات الموقع والوكلاء صالحة وجاهزة للنشر.');
process.exit(0);
