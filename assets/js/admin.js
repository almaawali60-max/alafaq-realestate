import {
  ALLOWED_STATUSES,
  calcPricePerSqm,
  escapeHtml,
  formatNumber,
  formatPrice,
  formatPricePerSqm,
  generateNextCode,
  normalizeArabic,
  validateListing,
} from './shared.js';

const TOKEN_STORAGE_KEY = 'alafaq_gh_token';

const state = {
  site: null,
  listings: [],
  dirty: false,
  editingOriginalCode: null,
  filters: {
    search: '',
    status: 'all',
    visibility: 'all',
    quality: 'all',
  },
};

const dom = {
  dirtyBanner: document.getElementById('dirty-banner'),
  kpiTotal: document.getElementById('kpi-total'),
  kpiPublished: document.getElementById('kpi-published'),
  kpiAvailable: document.getElementById('kpi-available'),
  kpiReview: document.getElementById('kpi-review'),
  kpiWarnings: document.getElementById('kpi-warnings'),
  search: document.getElementById('admin-search'),
  filterStatus: document.getElementById('admin-filter-status'),
  filterVis: document.getElementById('admin-filter-vis'),
  filterQuality: document.getElementById('admin-filter-quality'),
  resetBtn: document.getElementById('admin-reset-btn'),
  count: document.getElementById('admin-count'),
  tbody: document.getElementById('admin-table-body'),
  addBtn: document.getElementById('add-listing-btn'),
  downloadJsonBtn: document.getElementById('download-json-btn'),
  bannerDownloadBtn: document.getElementById('banner-download-btn'),
  boxDownloadBtn: document.getElementById('box-download-btn'),
  copyJsonBtn: document.getElementById('copy-json-btn'),
  exportCsvBtn: document.getElementById('export-csv-btn'),
  importJsonInput: document.getElementById('import-json-input'),
  runValidationBtn: document.getElementById('run-validation-btn'),
  ghOwner: document.getElementById('gh-owner'),
  ghRepo: document.getElementById('gh-repo'),
  ghBranch: document.getElementById('gh-branch'),
  ghToken: document.getElementById('gh-token'),
  ghCommitMsg: document.getElementById('gh-commit-msg'),
  publishGithubBtn: document.getElementById('publish-github-btn'),
  clearTokenBtn: document.getElementById('clear-token-btn'),
  publishStatus: document.getElementById('publish-status'),
  modal: document.getElementById('listing-modal'),
  modalTitle: document.getElementById('modal-title'),
  modalCloseBtn: document.getElementById('modal-close-btn'),
  modalCancelBtn: document.getElementById('modal-cancel-btn'),
  form: document.getElementById('listing-form'),
  formErrors: document.getElementById('form-errors'),
  fCode: document.getElementById('f-code'),
  fType: document.getElementById('f-type'),
  fTitle: document.getElementById('f-title'),
  fRegion: document.getElementById('f-region'),
  fSubarea: document.getElementById('f-subarea'),
  fPlot: document.getElementById('f-plot'),
  fStatus: document.getElementById('f-status'),
  fArea: document.getElementById('f-area'),
  fPrice: document.getElementById('f-price'),
  fPpmPreview: document.getElementById('f-ppm-preview'),
  fFeatures: document.getElementById('f-features'),
  fPublished: document.getElementById('f-published'),
  fUrgent: document.getElementById('f-urgent'),
  fNotes: document.getElementById('f-notes'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 2800);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function markDirty(isDirty = true) {
  state.dirty = isDirty;
  dom.dirtyBanner.classList.toggle('visible', isDirty);
}

function buildPayload() {
  return {
    schemaVersion: 1,
    updatedAt: todayIso(),
    listings: state.listings,
  };
}

function getFilteredRows() {
  const q = normalizeArabic(state.filters.search);
  return state.listings.filter((item) => {
    if (state.filters.status !== 'all' && item.status !== state.filters.status) return false;
    if (state.filters.visibility === 'published' && item.published === false) return false;
    if (state.filters.visibility === 'hidden' && item.published !== false) return false;

    const { errors, warnings } = validateListing(item);
    if (state.filters.quality === 'warnings' && errors.length === 0 && warnings.length === 0) {
      return false;
    }
    if (state.filters.quality === 'notes' && !String(item.internalNotes || '').trim()) {
      return false;
    }

    if (q) {
      const hay = normalizeArabic(
        [
          item.code,
          item.title,
          item.region,
          item.subArea,
          item.plotNumber,
          item.type,
          item.status,
          item.internalNotes,
          (item.features || []).join(' '),
        ].join(' ')
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderKpis() {
  const total = state.listings.length;
  const published = state.listings.filter((i) => i.published !== false).length;
  const available = state.listings.filter((i) => i.status === 'متاحة' && i.published !== false).length;
  const review = state.listings.filter((i) => i.status === 'تحت المعاينة').length;
  const warnings = state.listings.filter((i) => {
    const res = validateListing(i);
    return res.errors.length > 0 || res.warnings.length > 0;
  }).length;

  dom.kpiTotal.textContent = formatNumber(total);
  dom.kpiPublished.textContent = formatNumber(published);
  dom.kpiAvailable.textContent = formatNumber(available);
  dom.kpiReview.textContent = formatNumber(review);
  dom.kpiWarnings.textContent = formatNumber(warnings);
}

function renderTable() {
  renderKpis();
  const rows = getFilteredRows();
  dom.count.textContent = `عرض ${formatNumber(rows.length)} من أصل ${formatNumber(state.listings.length)} عرض`;

  if (!rows.length) {
    dom.tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;">لا توجد عروض مطابقة للتصفية الحالية.</td></tr>';
    return;
  }

  dom.tbody.innerHTML = rows
    .map((item) => {
      const validation = validateListing(item);
      const isPub = item.published !== false;
      const ppmText = formatPricePerSqm(item.priceOmr, item.areaSqm);
      const statusOptions = ALLOWED_STATUSES.map(
        (st) => `<option value="${escapeHtml(st)}"${item.status === st ? ' selected' : ''}>${escapeHtml(st)}</option>`
      ).join('');

      const warningBadges = [...validation.errors, ...validation.warnings]
        .map((w) => `<div class="warning-pill">تنبيه: ${escapeHtml(w)}</div>`)
        .join('');

      return `
        <tr class="${isPub ? '' : 'is-hidden-row'}" data-code="${escapeHtml(item.code)}">
          <td><span class="code-badge">${escapeHtml(item.code)}</span></td>
          <td>
            <div class="listing-cell-title">${escapeHtml(item.title)}</div>
            <div class="listing-cell-sub">${escapeHtml(item.type || '')}${item.plotNumber ? ` • قطعة ${escapeHtml(item.plotNumber)}` : ''}${item.urgent ? ' • مالك مستعجل' : ''}</div>
            ${item.internalNotes ? `<div class="internal-note-pill">ملاحظة داخلية: ${escapeHtml(item.internalNotes)}</div>` : ''}
            ${warningBadges}
          </td>
          <td>
            <strong>${escapeHtml(item.region || 'غير محددة')}</strong>
            <div class="listing-cell-sub">${escapeHtml(item.subArea || '—')}</div>
          </td>
          <td>${item.areaSqm ? `${formatNumber(item.areaSqm)} م²` : '<span style="color:#c8102e;font-weight:700;">ناقصة</span>'}</td>
          <td>
            <strong>${escapeHtml(formatPrice(item.priceOmr))}</strong>
            <div class="listing-cell-sub">${escapeHtml(ppmText || '—')}</div>
          </td>
          <td>
            <select class="mini-select row-status-select" data-code="${escapeHtml(item.code)}" aria-label="تغيير حالة ${escapeHtml(item.code)}">
              ${statusOptions}
            </select>
          </td>
          <td>
            <button type="button" class="toggle-vis-btn ${isPub ? 'published' : 'hidden'}" data-code="${escapeHtml(item.code)}">
              ${isPub ? 'منشور' : 'مخفي'}
            </button>
          </td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn-outline btn-sm row-edit-btn" data-code="${escapeHtml(item.code)}">تعديل</button>
              <button type="button" class="btn btn-outline btn-sm row-del-btn" data-code="${escapeHtml(item.code)}" style="color:#c8102e;">حذف</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  // Inline row listeners
  dom.tbody.querySelectorAll('.row-status-select').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const target = state.listings.find((l) => l.code === sel.dataset.code);
      if (target) {
        target.status = e.target.value;
        target.updatedAt = todayIso();
        markDirty(true);
        renderTable();
        showToast(`تم تحديث حالة ${target.code} إلى «${target.status}»`);
      }
    });
  });

  dom.tbody.querySelectorAll('.toggle-vis-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.listings.find((l) => l.code === btn.dataset.code);
      if (target) {
        target.published = target.published === false;
        target.updatedAt = todayIso();
        markDirty(true);
        renderTable();
        showToast(target.published ? `تم نشر ${target.code} للعملاء` : `تم إخفاء ${target.code} من الموقع العام`);
      }
    });
  });

  dom.tbody.querySelectorAll('.row-edit-btn').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.code));
  });

  dom.tbody.querySelectorAll('.row-del-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.code;
      if (!window.confirm(`هل تريد حذف العرض ${code} نهائياً؟ (يمكنك إخفاؤه أو تغييره إلى «مباعة» بدلاً من الحذف)`)) {
        return;
      }
      state.listings = state.listings.filter((l) => l.code !== code);
      markDirty(true);
      renderTable();
      showToast(`تم حذف العرض ${code}`);
    });
  });
}

function updatePpmPreview() {
  const ppm = calcPricePerSqm(dom.fPrice.value, dom.fArea.value);
  dom.fPpmPreview.textContent = ppm !== null ? `${formatNumber(ppm, 1)} ر.ع / م²` : 'أدخل السعر والمساحة للحساب';
}

function openModal(code = null) {
  dom.formErrors.classList.remove('visible');
  dom.formErrors.innerHTML = '';

  if (code) {
    const item = state.listings.find((l) => l.code === code);
    if (!item) return;
    state.editingOriginalCode = item.code;
    dom.modalTitle.textContent = `تعديل العرض ${item.code}`;
    dom.fCode.value = item.code;
    dom.fType.value = item.type || 'أرض سكنية';
    dom.fTitle.value = item.title || '';
    dom.fRegion.value = item.region || '';
    dom.fSubarea.value = item.subArea || '';
    dom.fPlot.value = item.plotNumber || '';
    dom.fStatus.value = item.status || 'متاحة';
    dom.fArea.value = item.areaSqm ?? '';
    dom.fPrice.value = item.priceOmr ?? '';
    dom.fFeatures.value = (item.features || []).join('، ');
    dom.fPublished.checked = item.published !== false;
    dom.fUrgent.checked = Boolean(item.urgent);
    dom.fNotes.value = item.internalNotes || '';
  } else {
    state.editingOriginalCode = null;
    dom.modalTitle.textContent = 'إضافة عرض جديد';
    dom.form.reset();
    dom.fCode.value = generateNextCode(state.listings);
    dom.fType.value = 'أرض سكنية';
    dom.fStatus.value = 'متاحة';
    dom.fPublished.checked = true;
    dom.fUrgent.checked = false;
  }

  updatePpmPreview();
  dom.modal.classList.add('open');
  dom.fTitle.focus();
}

function closeModal() {
  dom.modal.classList.remove('open');
}

function handleSaveListing(e) {
  e.preventDefault();
  const code = dom.fCode.value.trim().toUpperCase();
  const areaVal = dom.fArea.value.trim() ? Number(dom.fArea.value) : null;
  const priceVal = Number(dom.fPrice.value);
  const features = dom.fFeatures.value
    .split(/[،,]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const candidate = {
    code,
    title: dom.fTitle.value.trim(),
    region: dom.fRegion.value.trim() || 'غير محددة',
    subArea: dom.fSubarea.value.trim() || '',
    plotNumber: dom.fPlot.value.trim(),
    type: dom.fType.value,
    areaSqm: Number.isFinite(areaVal) && areaVal > 0 ? areaVal : null,
    priceOmr: priceVal,
    status: dom.fStatus.value,
    urgent: dom.fUrgent.checked,
    features,
    published: dom.fPublished.checked,
    internalNotes: dom.fNotes.value.trim(),
    updatedAt: todayIso(),
  };

  const { errors } = validateListing(candidate);

  // Check duplicate code
  const duplicate = state.listings.find(
    (l) => l.code.toUpperCase() === code && l.code !== state.editingOriginalCode
  );
  if (duplicate) {
    errors.push(`الكود ${code} مستخدم بالفعل في عرض آخر`);
  }

  if (errors.length) {
    dom.formErrors.innerHTML = errors.map((err) => `<div>• ${escapeHtml(err)}</div>`).join('');
    dom.formErrors.classList.add('visible');
    return;
  }

  if (state.editingOriginalCode) {
    const idx = state.listings.findIndex((l) => l.code === state.editingOriginalCode);
    if (idx !== -1) state.listings[idx] = candidate;
    showToast(`تم حفظ تعديلات العرض ${candidate.code}`);
  } else {
    state.listings.push(candidate);
    showToast(`تمت إضافة العرض ${candidate.code}`);
  }

  markDirty(true);
  closeModal();
  renderTable();
}

function downloadJson() {
  const jsonText = JSON.stringify(buildPayload(), null, 2) + '\n';
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'listings.json';
  a.click();
  URL.revokeObjectURL(url);
  showToast('تم تنزيل ملف listings.json');
}

function copyJson() {
  const jsonText = JSON.stringify(buildPayload(), null, 2);
  navigator.clipboard
    .writeText(jsonText)
    .then(() => showToast('تم نسخ JSON إلى الحافظة'))
    .catch(() => showToast('تعذر النسخ التلقائي — استخدم زر التنزيل'));
}

function exportCsv() {
  const headers = [
    'الكود',
    'العنوان',
    'الولاية',
    'المرحلة/المربع',
    'رقم القطعة',
    'النوع',
    'المساحة (م²)',
    'السعر (ر.ع)',
    'سعر المتر',
    'الحالة',
    'منشور',
    'مستعجل',
    'المميزات',
    'ملاحظات داخلية',
  ];

  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const lines = [headers.map(escapeCsv).join(',')];
  for (const item of state.listings) {
    const ppm = calcPricePerSqm(item.priceOmr, item.areaSqm) ?? '';
    lines.push(
      [
        item.code,
        item.title,
        item.region,
        item.subArea,
        item.plotNumber,
        item.type,
        item.areaSqm ?? '',
        item.priceOmr,
        ppm,
        item.status,
        item.published !== false ? 'نعم' : 'لا',
        item.urgent ? 'نعم' : 'لا',
        (item.features || []).join(' / '),
        item.internalNotes || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  // Add UTF-8 BOM for proper Arabic display in Microsoft Excel
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `alafaq-listings-${todayIso()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('تم تصدير ملف Excel (CSV)');
}

function handleImportJson(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const importedList = Array.isArray(parsed) ? parsed : parsed.listings;
      if (!Array.isArray(importedList)) {
        throw new Error('صيغة الملف غير صحيحة');
      }
      state.listings = importedList;
      markDirty(true);
      renderTable();
      showToast(`تم استيراد ${importedList.length} عرضاً بنجاح`);
    } catch (err) {
      showToast(`فشل استيراد الملف: ${err.message}`);
    }
    dom.importJsonInput.value = '';
  };
  reader.readAsText(file, 'utf-8');
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

async function publishToGitHub() {
  const owner = dom.ghOwner.value.trim();
  const repo = dom.ghRepo.value.trim();
  const branch = dom.ghBranch.value.trim() || 'main';
  const token = dom.ghToken.value.trim();
  const commitMsg = dom.ghCommitMsg.value.trim() || `تحديث العروض (${todayIso()})`;
  const path = state.site?.github?.listingsPath || 'data/listings.json';

  if (!owner || !repo || !token) {
    dom.publishStatus.className = 'publish-status err';
    dom.publishStatus.textContent = 'يرجى إدخال اسم المالك والمستودع ورمز GitHub Token أولاً.';
    return;
  }

  // Validate all listings before pushing
  const blockingErrors = [];
  const seenCodes = new Set();
  for (const item of state.listings) {
    const res = validateListing(item);
    if (res.errors.length) {
      blockingErrors.push(`${item.code}: ${res.errors.join(' | ')}`);
    }
    if (seenCodes.has(item.code)) {
      blockingErrors.push(`كود مكرر: ${item.code}`);
    }
    seenCodes.add(item.code);
  }

  if (blockingErrors.length) {
    dom.publishStatus.className = 'publish-status err';
    dom.publishStatus.textContent = `لا يمكن النشر قبل إصلاح الأخطاء: ${blockingErrors[0]}`;
    return;
  }

  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors in restricted contexts
  }

  dom.publishGithubBtn.disabled = true;
  dom.publishStatus.className = 'publish-status';
  dom.publishStatus.textContent = 'جاري الاتصال بـ GitHub ونشر التحديث...';

  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  try {
    let sha = undefined;
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    } else if (getRes.status !== 404) {
      const errBody = await getRes.json().catch(() => ({}));
      throw new Error(errBody.message || `HTTP ${getRes.status}`);
    }

    const contentStr = JSON.stringify(buildPayload(), null, 2) + '\n';
    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: commitMsg,
        content: utf8ToBase64(contentStr),
        branch,
        sha,
      }),
    });

    if (!putRes.ok) {
      const errBody = await putRes.json().catch(() => ({}));
      throw new Error(errBody.message || `فشل النشر (HTTP ${putRes.status})`);
    }

    markDirty(false);
    dom.publishStatus.className = 'publish-status ok';
    dom.publishStatus.textContent = 'تم نشر التعديلات بنجاح على GitHub! سيتحدث الموقع العام خلال أقل من دقيقة.';
    showToast('تم النشر بنجاح إلى GitHub');
  } catch (err) {
    dom.publishStatus.className = 'publish-status err';
    dom.publishStatus.textContent = `تعذر النشر: ${err.message}`;
  } finally {
    dom.publishGithubBtn.disabled = false;
  }
}

function runQualityCheck() {
  let errCount = 0;
  let warnCount = 0;
  for (const item of state.listings) {
    const res = validateListing(item);
    errCount += res.errors.length;
    warnCount += res.warnings.length;
  }
  if (errCount === 0 && warnCount === 0) {
    showToast('جميع العروض سليمة ومكتملة 100%');
  } else {
    state.filters.quality = 'warnings';
    dom.filterQuality.value = 'warnings';
    renderTable();
    showToast(`تم رصد ${errCount} أخطاء و${warnCount} تنبيهات جودة — تم عرضها في الجدول`);
  }
}

function bindEvents() {
  dom.search.addEventListener('input', (e) => {
    state.filters.search = e.target.value;
    renderTable();
  });
  dom.filterStatus.addEventListener('change', (e) => {
    state.filters.status = e.target.value;
    renderTable();
  });
  dom.filterVis.addEventListener('change', (e) => {
    state.filters.visibility = e.target.value;
    renderTable();
  });
  dom.filterQuality.addEventListener('change', (e) => {
    state.filters.quality = e.target.value;
    renderTable();
  });
  dom.resetBtn.addEventListener('click', () => {
    state.filters = { search: '', status: 'all', visibility: 'all', quality: 'all' };
    dom.search.value = '';
    dom.filterStatus.value = 'all';
    dom.filterVis.value = 'all';
    dom.filterQuality.value = 'all';
    renderTable();
  });

  dom.addBtn.addEventListener('click', () => openModal(null));
  dom.modalCloseBtn.addEventListener('click', closeModal);
  dom.modalCancelBtn.addEventListener('click', closeModal);
  dom.modal.addEventListener('click', (e) => {
    if (e.target === dom.modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dom.modal.classList.contains('open')) closeModal();
  });

  dom.fArea.addEventListener('input', updatePpmPreview);
  dom.fPrice.addEventListener('input', updatePpmPreview);
  dom.form.addEventListener('submit', handleSaveListing);

  dom.downloadJsonBtn.addEventListener('click', downloadJson);
  dom.bannerDownloadBtn.addEventListener('click', downloadJson);
  dom.boxDownloadBtn.addEventListener('click', downloadJson);
  dom.copyJsonBtn.addEventListener('click', copyJson);
  dom.exportCsvBtn.addEventListener('click', exportCsv);
  dom.importJsonInput.addEventListener('change', handleImportJson);
  dom.runValidationBtn.addEventListener('click', runQualityCheck);

  dom.publishGithubBtn.addEventListener('click', publishToGitHub);
  dom.clearTokenBtn.addEventListener('click', () => {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore
    }
    dom.ghToken.value = '';
    showToast('تم مسح رمز GitHub المحفوظ محلياً');
  });

  window.addEventListener('beforeunload', (e) => {
    if (state.dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

async function init() {
  bindEvents();

  try {
    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (savedToken) dom.ghToken.value = savedToken;
  } catch {
    // ignore
  }

  try {
    const cacheBust = `?v=${Date.now()}`;
    const [siteRes, listingsRes] = await Promise.all([
      fetch(`data/site.json${cacheBust}`),
      fetch(`data/listings.json${cacheBust}`),
    ]);
    state.site = await siteRes.json();
    const payload = await listingsRes.json();
    state.listings = Array.isArray(payload.listings) ? payload.listings : [];

    if (state.site?.github) {
      dom.ghOwner.value = state.site.github.owner || dom.ghOwner.value;
      dom.ghRepo.value = state.site.github.repo || dom.ghRepo.value;
      dom.ghBranch.value = state.site.github.branch || dom.ghBranch.value;
    }

    renderTable();
  } catch (err) {
    console.error(err);
    dom.tbody.innerHTML = '<tr><td colspan="8" style="color:#c8102e;padding:24px;">تعذر تحميل ملفات البيانات. تأكد من فتح البوابة عبر خادم ويب أو GitHub Pages.</td></tr>';
  }
}

init();
