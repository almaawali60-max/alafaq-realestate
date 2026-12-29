#!/usr/bin/env node
/**
 * Unified CLI for AI Agents & Operators of Al-Afaq Real Estate.
 * Operates strictly on structured JSON files (never touches HTML/CSS).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_STATUSES,
  LEAD_STATUSES,
  calcPricePerSqm,
  generateNextCode,
  generateNextId,
  matchListingsForLead,
  validateListing,
} from '../assets/js/shared.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const PATHS = {
  site: path.join(rootDir, 'data/site.json'),
  listings: path.join(rootDir, 'data/listings.json'),
  insights: path.join(rootDir, 'data/market-insights.json'),
  sourcing: path.join(rootDir, 'data/internal/sourcing.json'),
  leads: path.join(rootDir, 'data/internal/leads.json'),
  tasks: path.join(rootDir, 'data/internal/agent-tasks.json'),
};

const today = new Date().toISOString().slice(0, 10);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, obj, touchDate = true) {
  if (touchDate && obj && typeof obj === 'object' && 'updatedAt' in obj) {
    obj.updatedAt = today;
  }
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2) + '\n', 'utf8');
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
  console.log(`أداة تشغيل وإدارة الآفاق العقارية للوكلاء الاصطناعيين (CLI)

إدارة العروض:
  list         [--origin company|external_owner] [--status "..."] [--region "..."] [--warnings]
  stats
  add          --title "..." --region "..." --price 12000 [--area 600] [--subarea "..."] [--plot "..."] [--type "أرض سكنية"] [--features "كونر,زاوية"] [--notes "..."] [--urgent] [--hidden]
  add-external --title "..." --region "..." --price 9500 --owner-direct --ad-url "https://..." --platform "إنستغرام" --contact "..." [--evidence "..."] [--area 600] [--subarea "..."] [--agent "..."]
  update       <CODE> [--title "..."] [--region "..."] [--subarea "..."] [--area 600] [--price 9000] [--status "..."] [--notes "..."]
  status       <CODE> "<متاحة|تحت المعاينة|محجوزة|مباعة>"
  sold|hide|publish <CODE>

إدارة العملاء المحتملين (وكيل استقطاب العملاء):
  lead-list    [--status "جديد"]
  lead-add     --name "..." --region "العامرات" --budget 10000 --platform "إنستغرام" --url "https://..." [--type "أرض سكنية"] [--req "..."] [--agent "..."]
  lead-match   <LEAD-ID>

المعلومات العقارية وحسابات التواصل والمهام:
  insight-add  --title "..." --region "العامرات" --summary "..." [--tag "تحديث أسعار"] [--agent "..."]
  pulse-set    "نص نبض السوق المحدث..."
  social-set   <instagram|twitter|facebook> --url "https://..." [--handle "@..."] [--enabled true|false]
  task-list
  task-add     --agent <agent-sourcing|agent-leads|agent-market|agent-qa> --title "..." [--criteria "..."] [--priority "عالية"]`);
  process.exit(0);
}

// =========================================================================
// LISTINGS COMMANDS
// =========================================================================
if (command === 'list') {
  const doc = readJson(PATHS.listings);
  const srcDoc = readJson(PATHS.sourcing);
  const srcMap = new Map((srcDoc.records || []).map((r) => [String(r.code).toUpperCase(), r]));

  let rows = doc.listings;
  if (flags.origin) rows = rows.filter((i) => (i.origin || 'company') === flags.origin);
  if (flags.status) rows = rows.filter((i) => i.status === flags.status);
  if (flags.region) rows = rows.filter((i) => i.region === flags.region);
  if (flags.warnings) {
    rows = rows.filter((i) => {
      const r = validateListing(i, srcMap);
      return r.errors.length > 0 || r.warnings.length > 0;
    });
  }
  for (const item of rows) {
    const ppm = calcPricePerSqm(item.priceOmr, item.areaSqm);
    const vis = item.published === false ? '[مخفي]' : '[منشور]';
    const orig = item.origin === 'external_owner' ? '[خارجي-مالك]' : '[الآفاق]';
    const rec = srcMap.get(String(item.code).toUpperCase());
    const srcInfo = rec ? ` | إعلان: ${rec.originalAdUrl}` : '';
    const note = item.internalNotes ? ` | داخلي: ${item.internalNotes}` : '';
    console.log(
      `${item.code} ${orig} ${vis} | ${item.title} | ${item.region} | ${item.areaSqm ?? '-'}م² | ${item.priceOmr} ر.ع (${ppm ?? '-'} /م²) | ${item.status}${srcInfo}${note}`
    );
  }
  console.log(`\nالإجمالي: ${rows.length} عرض`);
  process.exit(0);
}

if (command === 'stats') {
  const listDoc = readJson(PATHS.listings);
  const srcDoc = readJson(PATHS.sourcing);
  const leadsDoc = readJson(PATHS.leads);
  const tasksDoc = readJson(PATHS.tasks);
  const insDoc = readJson(PATHS.insights);
  const srcMap = new Map((srcDoc.records || []).map((r) => [String(r.code).toUpperCase(), r]));

  const byStatus = {};
  const byOrigin = { company: 0, external_owner: 0 };
  let warningCount = 0;
  for (const item of listDoc.listings) {
    byStatus[item.status] = (byStatus[item.status] || 0) + 1;
    byOrigin[item.origin || 'company'] = (byOrigin[item.origin || 'company'] || 0) + 1;
    const v = validateListing(item, srcMap);
    if (v.errors.length || v.warnings.length) warningCount++;
  }
  console.log(
    JSON.stringify(
      {
        updatedAt: listDoc.updatedAt,
        listings: { total: listDoc.listings.length, byOrigin, byStatus, needsReview: warningCount },
        leads: (leadsDoc.leads || []).length,
        activeTasks: (tasksDoc.tasks || []).filter((t) => t.status !== 'مكتملة').length,
        insights: (insDoc.insights || []).length,
      },
      null,
      2
    )
  );
  process.exit(0);
}

if (command === 'add' || command === 'add-external') {
  const isExternal = command === 'add-external';
  const listDoc = readJson(PATHS.listings);
  const srcDoc = readJson(PATHS.sourcing);
  const code = flags.code ? String(flags.code).trim().toUpperCase() : generateNextCode(listDoc.listings);

  if (listDoc.listings.some((i) => i.code.toUpperCase() === code)) {
    console.error(`خطأ: الكود ${code} موجود مسبقاً.`);
    process.exit(1);
  }

  const ownerDirect = isExternal ? Boolean(flags['owner-direct']) : true;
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
    origin: isExternal ? 'external_owner' : 'company',
    ownerDirect,
    updatedAt: today,
  };

  const srcMap = new Map((srcDoc.records || []).map((r) => [String(r.code).toUpperCase(), r]));
  let sourceRecord = null;
  if (isExternal) {
    sourceRecord = {
      code,
      originalAdUrl: String(flags['ad-url'] || '').trim(),
      platform: String(flags.platform || 'أخرى').trim(),
      ownerDirectConfirmed: ownerDirect,
      ownerVerificationEvidence: String(flags.evidence || 'تأكيد من نص الإعلان أنه من المالك مباشرة').trim(),
      contactMethod: String(flags.contact || '').trim(),
      capturedAt: today,
      agentName: String(flags.agent || 'وكيل العروض الخارجية').trim(),
    };
    srcMap.set(code, sourceRecord);
  }

  const res = validateListing(newItem, srcMap);
  if (isExternal && !sourceRecord.contactMethod) {
    res.errors.push('يجب تمرير طريقة الوصول لصاحب الإعلان عبر --contact');
  }

  if (res.errors.length) {
    console.error('فشل إضافة العرض بسبب أخطاء التحقق:');
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  listDoc.listings.push(newItem);
  writeJson(PATHS.listings, listDoc);
  if (sourceRecord) {
    srcDoc.records.push(sourceRecord);
    writeJson(PATHS.sourcing, srcDoc);
  }
  console.log(
    isExternal
      ? `تمت إضافة العرض الخارجي الموثق من المالك (${code}) وحفظ رابط الإعلان الرئيسي في data/internal/sourcing.json.`
      : `تمت إضافة عرض الشركة المباشر (${code}) بنجاح.`
  );
  process.exit(0);
}

// =========================================================================
// LEADS COMMANDS (POTENTIAL CUSTOMERS)
// =========================================================================
if (command === 'lead-list') {
  const leadsDoc = readJson(PATHS.leads);
  const listDoc = readJson(PATHS.listings);
  let rows = leadsDoc.leads || [];
  if (flags.status) rows = rows.filter((l) => l.status === flags.status);

  for (const lead of rows) {
    const matches = matchListingsForLead(lead, listDoc.listings, 3).map((m) => m.code);
    console.log(
      `${lead.id} [${lead.status}] | ${lead.name} | ${lead.requestedRegion} (${lead.requestedType}) | ميزانية: ${lead.budgetOmr || '-'} ر.ع | المنصة: ${lead.sourcePlatform} | مطابقات: ${matches.join(', ') || 'لا يوجد'}`
    );
  }
  console.log(`\nإجمالي العملاء المحتملين: ${rows.length}`);
  process.exit(0);
}

if (command === 'lead-add') {
  const leadsDoc = readJson(PATHS.leads);
  const listDoc = readJson(PATHS.listings);
  const name = String(flags.name || '').trim();
  const region = String(flags.region || '').trim();
  const url = String(flags.url || '').trim();
  if (!name || !region || !url) {
    console.error('خطأ: يجب تمرير --name و --region و --url لتسجيل عميل محتمل.');
    process.exit(1);
  }
  const newLead = {
    id: generateNextId(leadsDoc.leads, 'LEAD', 'id'),
    name,
    sourcePlatform: String(flags.platform || 'إنستغرام').trim(),
    sourceUrl: url,
    contactHint: String(flags.contact || '').trim(),
    requestedRegion: region,
    requestedType: String(flags.type || 'أرض سكنية').trim(),
    budgetOmr: Number(flags.budget) || 0,
    requirements: String(flags.req || '').trim(),
    status: 'جديد',
    foundByAgent: String(flags.agent || 'وكيل استقطاب العملاء').trim(),
    createdAt: today,
    notes: String(flags.notes || '').trim(),
  };
  leadsDoc.leads.unshift(newLead);
  writeJson(PATHS.leads, leadsDoc);
  const matches = matchListingsForLead(newLead, listDoc.listings, 3);
  console.log(`تم تسجيل العميل المحتمل ${newLead.id} بنجاح.`);
  if (matches.length) {
    console.log('العروض المطابقة المقترحة:', matches.map((m) => `${m.code} (${m.title} - ${m.priceOmr} ر.ع)`).join(' | '));
  }
  process.exit(0);
}

if (command === 'lead-match') {
  const leadId = String(positional[0] || '').trim().toUpperCase();
  const leadsDoc = readJson(PATHS.leads);
  const listDoc = readJson(PATHS.listings);
  const lead = (leadsDoc.leads || []).find((l) => l.id.toUpperCase() === leadId);
  if (!lead) {
    console.error(`لم يتم العثور على العميل ${leadId}`);
    process.exit(1);
  }
  const matches = matchListingsForLead(lead, listDoc.listings, 5);
  console.log(`مطابقات العميل ${lead.id} (${lead.name} — ${lead.requestedRegion} / ${lead.budgetOmr} ر.ع):`);
  for (const m of matches) {
    console.log(`  - ${m.code}: ${m.title} | ${m.areaSqm ?? '-'}م² | ${m.priceOmr} ر.ع`);
  }
  process.exit(0);
}

// =========================================================================
// MARKET INSIGHTS, SOCIAL ACCOUNTS & AGENT TASKS
// =========================================================================
if (command === 'insight-add') {
  const insDoc = readJson(PATHS.insights);
  const title = String(flags.title || '').trim();
  const summary = String(flags.summary || '').trim();
  const region = String(flags.region || 'سلطنة عُمان').trim();
  if (!title || !summary) {
    console.error('خطأ: يجب تمرير --title و --summary لإضافة معلومة عقارية.');
    process.exit(1);
  }
  const item = {
    id: generateNextId(insDoc.insights, 'INS', 'id'),
    title,
    region,
    tag: String(flags.tag || 'تحديث أسعار').trim(),
    summary,
    date: today,
    agentName: String(flags.agent || 'وكيل السوق العقاري').trim(),
    published: true,
  };
  insDoc.insights.unshift(item);
  writeJson(PATHS.insights, insDoc);
  console.log(`تمت إضافة المعلومة العقارية ${item.id} بنجاح.`);
  process.exit(0);
}

if (command === 'pulse-set') {
  const pulse = String(positional[0] || flags.text || '').trim();
  if (!pulse) {
    console.error('خطأ: يرجى كتابة نص نبض السوق.');
    process.exit(1);
  }
  const insDoc = readJson(PATHS.insights);
  insDoc.marketPulse = pulse;
  writeJson(PATHS.insights, insDoc);
  console.log('تم تحديث نبض السوق العقاري بنجاح.');
  process.exit(0);
}

if (command === 'social-set') {
  const channel = String(positional[0] || '').trim().toLowerCase();
  if (!['instagram', 'twitter', 'facebook'].includes(channel)) {
    console.error('خطأ: المنصة يجب أن تكون instagram أو twitter أو facebook');
    process.exit(1);
  }
  const site = readJson(PATHS.site);
  site.social = site.social || {};
  const labels = { instagram: 'إنستغرام', twitter: 'إكس (تويتر)', facebook: 'فيسبوك' };
  const current = site.social[channel] || { label: labels[channel], enabled: false, handle: '', url: '' };
  if (flags.url !== undefined) current.url = String(flags.url).trim();
  if (flags.handle !== undefined) current.handle = String(flags.handle).trim();
  const en = parseBool(flags.enabled);
  current.enabled = en !== undefined ? en : Boolean(current.url);
  site.social[channel] = current;
  if (channel === 'instagram' && current.url) {
    site.instagram = { handle: current.handle, url: current.url };
  }
  writeJson(PATHS.site, site, false);
  console.log(`تم تحديث حساب ${labels[channel]} بنجاح.`);
  process.exit(0);
}

if (command === 'task-list') {
  const tasksDoc = readJson(PATHS.tasks);
  for (const t of tasksDoc.tasks || []) {
    console.log(`${t.id} [${t.status}] (${t.agentId}) | ${t.title} | الأولوية: ${t.priority}`);
  }
  process.exit(0);
}

if (command === 'task-add') {
  const tasksDoc = readJson(PATHS.tasks);
  const agentId = String(flags.agent || '').trim();
  const title = String(flags.title || '').trim();
  if (!agentId || !title) {
    console.error('خطأ: يجب تمرير --agent و --title.');
    process.exit(1);
  }
  const task = {
    id: generateNextId(tasksDoc.tasks, 'TASK', 'id'),
    agentId,
    type: agentId.replace('agent-', ''),
    title,
    criteria: String(flags.criteria || '').trim(),
    channels: flags.channels ? String(flags.channels).split(/[،,]/).map((s) => s.trim()) : ['إنستغرام', 'إكس (تويتر)', 'فيسبوك'],
    priority: String(flags.priority || 'عالية').trim(),
    status: 'نشطة',
    lastRunAt: today,
    outputSummary: 'مهمة جديدة جاهزة للتنفيذ',
  };
  tasksDoc.tasks.unshift(task);
  writeJson(PATHS.tasks, tasksDoc);
  console.log(`تمت إضافة المهمة ${task.id} للوكيل ${agentId}.`);
  process.exit(0);
}

// =========================================================================
// SINGLE LISTING MUTATIONS (status, sold, hide, publish, update)
// =========================================================================
const doc = readJson(PATHS.listings);
const srcDoc = readJson(PATHS.sourcing);
const srcMap = new Map((srcDoc.records || []).map((r) => [String(r.code).toUpperCase(), r]));
const targetCode = String(positional[0] || '').trim().toUpperCase();
if (!targetCode) {
  console.error('خطأ: يرجى تحديد كود العرض (مثل ALF-004) أو استخدام أمر صالح.');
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
    console.error(`حالة غير معتمدة. المسموح: ${ALLOWED_STATUSES.join('، ')}`);
    process.exit(1);
  }
  item.status = newStatus;
  item.updatedAt = today;
  writeJson(PATHS.listings, doc);
  console.log(`تم تغيير حالة ${item.code} إلى «${newStatus}».`);
  process.exit(0);
}

if (command === 'sold') {
  item.status = 'مباعة';
  item.updatedAt = today;
  writeJson(PATHS.listings, doc);
  console.log(`تم تحديث ${item.code} إلى «مباعة».`);
  process.exit(0);
}

if (command === 'hide' || command === 'publish') {
  item.published = command === 'publish';
  item.updatedAt = today;
  writeJson(PATHS.listings, doc);
  console.log(command === 'publish' ? `تم نشر ${item.code}.` : `تم إخفاء ${item.code}.`);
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
  const res = validateListing(item, srcMap);
  if (res.errors.length) {
    console.error('فشل التحديث بسبب أخطاء التحقق:');
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  writeJson(PATHS.listings, doc);
  console.log(`تم تحديث العرض ${item.code} بنجاح.`);
  process.exit(0);
}

console.error(`أمر غير معروف: ${command}`);
process.exit(1);
