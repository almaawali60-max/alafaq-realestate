#!/usr/bin/env node
/**
 * CLI management tool for AI agents and operators to safely manage listings.
 * Never edits HTML/CSS — operates strictly on data/listings.json with validation.
 *
 * Usage:
 *   node scripts/manage.mjs list [--status "متاحة"] [--region "العامرات"] [--warnings]
 *   node scripts/manage.mjs stats
 *   node scripts/manage.mjs add --title "..." --region "..." --price 12000 [--subarea "..."] [--plot "..."] [--type "أرض سكنية"] [--area 600] [--status "متاحة"] [--urgent] [--features "كونر,زاوية"] [--notes "..."] [--hidden]
 *   node scripts/manage.mjs update ALF-030 [--title "..."] [--region "..."] [--subarea "..."] [--plot "..."] [--area 600] [--price 8000] [--status "متاحة"] [--notes "..."] [--urgent true|false] [--published true|false]
 *   node scripts/manage.mjs status ALF-004 "متاحة"
 *   node scripts/manage.mjs sold ALF-002
 *   node scripts/manage.mjs hide ALF-004
 *   node scripts/manage.mjs publish ALF-004
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_STATUSES,
  calcPricePerSqm,
  generateNextCode,
  validateListing,
} from '../assets/js/shared.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const listingsPath = path.join(rootDir, 'data/listings.json');

function loadData() {
  return JSON.parse(fs.readFileSync(listingsPath, 'utf8'));
}

function saveData(doc) {
  doc.updatedAt = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(listingsPath, JSON.stringify(doc, null, 2) + '\n', 'utf8');
}

function parseFlags(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

function parseBool(val) {
  if (val === true || val === 'true' || val === '1' || val === 'yes') return true;
  if (val === false || val === 'false' || val === '0' || val === 'no') return false;
  return undefined;
}

const [, , command, ...rest] = process.argv;
const { flags, positional } = parseFlags(rest);

if (!command || command === 'help' || command === '--help') {
  console.log(`أداة إدارة عروض الآفاق العقارية (للـوكلاء والفريق)
الأوامر المتاحة:
  list    [--status "..."] [--region "..."] [--warnings]
  stats
  add     --title "..." --region "..." --price 12000 [--area 600] [--subarea "..."] [--plot "..."] [--type "أرض سكنية"] [--status "متاحة"] [--features "كونر,زاوية"] [--notes "..."] [--urgent] [--hidden]
  update  <CODE> [--title "..."] [--region "..."] [--subarea "..."] [--plot "..."] [--area 600] [--price 9000] [--status "..."] [--notes "..."] [--urgent true|false] [--published true|false]
  status  <CODE> "<متاحة|تحت المعاينة|محجوزة|مباعة>"
  sold    <CODE>
  hide    <CODE>
  publish <CODE>`);
  process.exit(0);
}

const doc = loadData();
const today = new Date().toISOString().slice(0, 10);

if (command === 'list') {
  let rows = doc.listings;
  if (flags.status) rows = rows.filter((i) => i.status === flags.status);
  if (flags.region) rows = rows.filter((i) => i.region === flags.region);
  if (flags.warnings) {
    rows = rows.filter((i) => {
      const r = validateListing(i);
      return r.errors.length > 0 || r.warnings.length > 0;
    });
  }
  for (const item of rows) {
    const ppm = calcPricePerSqm(item.priceOmr, item.areaSqm);
    const vis = item.published === false ? '[مخفي]' : '[منشور]';
    const note = item.internalNotes ? ` | داخلي: ${item.internalNotes}` : '';
    console.log(
      `${item.code} ${vis} | ${item.title} | ${item.region} | ${item.areaSqm ?? '-'}م² | ${item.priceOmr} ر.ع (${ppm ?? '-'} /م²) | ${item.status}${note}`
    );
  }
  console.log(`\nالإجمالي: ${rows.length} عرض`);
  process.exit(0);
}

if (command === 'stats') {
  const total = doc.listings.length;
  const published = doc.listings.filter((i) => i.published !== false).length;
  const byStatus = {};
  let warningCount = 0;
  for (const item of doc.listings) {
    byStatus[item.status] = (byStatus[item.status] || 0) + 1;
    const v = validateListing(item);
    if (v.errors.length || v.warnings.length) warningCount++;
  }
  console.log(JSON.stringify({ updatedAt: doc.updatedAt, total, published, byStatus, needsReview: warningCount }, null, 2));
  process.exit(0);
}

if (command === 'add') {
  const code = flags.code ? String(flags.code).trim().toUpperCase() : generateNextCode(doc.listings);
  if (doc.listings.some((i) => i.code.toUpperCase() === code)) {
    console.error(`خطأ: الكود ${code} موجود مسبقاً.`);
    process.exit(1);
  }

  const newItem = {
    code,
    title: String(flags.title || '').trim(),
    region: String(flags.region || 'غير محددة').trim(),
    subArea: String(flags.subarea || '').trim(),
    plotNumber: String(flags.plot || '').trim(),
    type: String(flags.type || 'أرض سكنية').trim(),
    areaSqm: flags.area ? Number(flags.area) : null,
    priceOmr: Number(flags.price),
    status: String(flags.status || 'متاحة').trim(),
    urgent: Boolean(flags.urgent),
    features: flags.features
      ? String(flags.features)
          .split(/[،,]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
    published: !flags.hidden,
    internalNotes: String(flags.notes || '').trim(),
    updatedAt: today,
  };

  const res = validateListing(newItem);
  if (res.errors.length) {
    console.error('فشل إضافة العرض بسبب أخطاء التحقق:');
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  doc.listings.push(newItem);
  saveData(doc);
  console.log(`تمت إضافة العرض ${newItem.code} بنجاح.`);
  if (res.warnings.length) {
    console.log('تنبيهات جودة:', res.warnings.join(' | '));
  }
  process.exit(0);
}

const targetCode = String(positional[0] || '').trim().toUpperCase();
if (!targetCode) {
  console.error('خطأ: يرجى تحديد كود العرض (مثل ALF-004).');
  process.exit(1);
}

const item = doc.listings.find((i) => i.code.toUpperCase() === targetCode);
if (!item) {
  console.error(`خطأ: لم يتم العثور على العرض ${targetCode}.`);
  process.exit(1);
}

if (command === 'status') {
  const newStatus = String(positional[1] || flags.status || '').trim();
  if (!ALLOWED_STATUSES.includes(newStatus)) {
    console.error(`حالة غير معتمدة. الحالات المسموحة: ${ALLOWED_STATUSES.join('، ')}`);
    process.exit(1);
  }
  item.status = newStatus;
  item.updatedAt = today;
  saveData(doc);
  console.log(`تم تغيير حالة ${item.code} إلى «${newStatus}».`);
  process.exit(0);
}

if (command === 'sold') {
  item.status = 'مباعة';
  item.updatedAt = today;
  saveData(doc);
  console.log(`تم تحديث ${item.code} إلى «مباعة».`);
  process.exit(0);
}

if (command === 'hide') {
  item.published = false;
  item.updatedAt = today;
  saveData(doc);
  console.log(`تم إخفاء ${item.code} من الموقع العام.`);
  process.exit(0);
}

if (command === 'publish') {
  item.published = true;
  item.updatedAt = today;
  saveData(doc);
  console.log(`تم نشر ${item.code} في الموقع العام.`);
  process.exit(0);
}

if (command === 'update') {
  if (flags.title !== undefined) item.title = String(flags.title).trim();
  if (flags.region !== undefined) item.region = String(flags.region).trim();
  if (flags.subarea !== undefined) item.subArea = String(flags.subarea).trim();
  if (flags.plot !== undefined) item.plotNumber = String(flags.plot).trim();
  if (flags.type !== undefined) item.type = String(flags.type).trim();
  if (flags.area !== undefined) item.areaSqm = flags.area === '' ? null : Number(flags.area);
  if (flags.price !== undefined) item.priceOmr = Number(flags.price);
  if (flags.status !== undefined) item.status = String(flags.status).trim();
  if (flags.notes !== undefined) item.internalNotes = String(flags.notes).trim();
  if (flags.features !== undefined) {
    item.features = String(flags.features)
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const urgentBool = parseBool(flags.urgent);
  if (urgentBool !== undefined) item.urgent = urgentBool;
  const pubBool = parseBool(flags.published);
  if (pubBool !== undefined) item.published = pubBool;

  item.updatedAt = today;
  const res = validateListing(item);
  if (res.errors.length) {
    console.error('فشل التحديث بسبب أخطاء التحقق:');
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  saveData(doc);
  console.log(`تم تحديث العرض ${item.code} بنجاح.`);
  process.exit(0);
}

console.error(`أمر غير معروف: ${command}`);
process.exit(1);
