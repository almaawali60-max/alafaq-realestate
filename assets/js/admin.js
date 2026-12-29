import {
  ALLOWED_STATUSES,
  LEAD_STATUSES,
  calcPricePerSqm,
  escapeHtml,
  formatNumber,
  formatPrice,
  formatPricePerSqm,
  generateNextCode,
  generateNextId,
  getOriginLabel,
  matchListingsForLead,
  normalizeArabic,
  validateListing,
} from './shared.js';

const TOKEN_STORAGE_KEY = 'alafaq_gh_token';

const state = {
  site: null,
  listings: [],
  sourcing: { schemaVersion: 1, updatedAt: '', rules: {}, records: [] },
  leads: { schemaVersion: 1, updatedAt: '', leads: [] },
  tasks: { schemaVersion: 1, updatedAt: '', agents: [], tasks: [] },
  insights: { schemaVersion: 1, updatedAt: '', marketPulse: '', insights: [] },
  dirtyFiles: new Set(),
  editingOriginalCode: null,
  activeTab: 'listings',
  filters: {
    search: '',
    origin: 'all',
    status: 'all',
    quality: 'all',
  },
};

const dom = {
  dirtyBanner: document.getElementById('dirty-banner'),
  dirtySummary: document.getElementById('dirty-summary'),
  bannerGotoPublish: document.getElementById('banner-goto-publish'),
  bannerDownloadBtn: document.getElementById('banner-download-btn'),
  kpiTotal: document.getElementById('kpi-total'),
  kpiExternal: document.getElementById('kpi-external'),
  kpiLeads: document.getElementById('kpi-leads'),
  kpiTasks: document.getElementById('kpi-tasks'),
  kpiWarnings: document.getElementById('kpi-warnings'),
  tabCountListings: document.getElementById('tab-count-listings'),
  tabCountLeads: document.getElementById('tab-count-leads'),
  tabCountTasks: document.getElementById('tab-count-tasks'),
  tabCountInsights: document.getElementById('tab-count-insights'),
  adminTabs: document.getElementById('admin-tabs'),
  search: document.getElementById('admin-search'),
  filterOrigin: document.getElementById('admin-filter-origin'),
  filterStatus: document.getElementById('admin-filter-status'),
  filterQuality: document.getElementById('admin-filter-quality'),
  resetBtn: document.getElementById('admin-reset-btn'),
  count: document.getElementById('admin-count'),
  tbody: document.getElementById('admin-table-body'),
  leadsBody: document.getElementById('leads-table-body'),
  leadForm: document.getElementById('lead-form'),
  agentsOverview: document.getElementById('agents-overview'),
  tasksBody: document.getElementById('tasks-table-body'),
  taskForm: document.getElementById('task-form'),
  insPulse: document.getElementById('ins-pulse'),
  insightForm: document.getElementById('insight-form'),
  insightsBody: document.getElementById('insights-table-body'),
  socIgEnabled: document.getElementById('soc-ig-enabled'),
  socIgHandle: document.getElementById('soc-ig-handle'),
  socIgUrl: document.getElementById('soc-ig-url'),
  socTwEnabled: document.getElementById('soc-tw-enabled'),
  socTwHandle: document.getElementById('soc-tw-handle'),
  socTwUrl: document.getElementById('soc-tw-url'),
  socFbEnabled: document.getElementById('soc-fb-enabled'),
  socFbHandle: document.getElementById('soc-fb-handle'),
  socFbUrl: document.getElementById('soc-fb-url'),
  saveSocialBtn: document.getElementById('save-social-btn'),
  addBtn: document.getElementById('add-listing-btn'),
  downloadJsonBtn: document.getElementById('download-json-btn'),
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
  fOrigin: document.getElementById('f-origin'),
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
  extBox: document.getElementById('external-sourcing-box'),
  fOwnerConfirmed: document.getElementById('f-owner-confirmed'),
  fAdUrl: document.getElementById('f-ad-url'),
  fAdPlatform: document.getElementById('f-ad-platform'),
  fAdContact: document.getElementById('f-ad-contact'),
  fAdEvidence: document.getElementById('f-ad-evidence'),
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

function markDirty(fileKey) {
  if (fileKey) state.dirtyFiles.add(fileKey);
  const count = state.dirtyFiles.size;
  dom.dirtyBanner.classList.toggle('visible', count > 0);
  if (count > 0) {
    dom.dirtySummary.textContent = `لديك تعديلات غير منشورة في (${count}) ملف بيانات. انشرها مباشرة إلى GitHub من تبويب «حسابات التواصل والنشر».`;
  }
}

function getSourcingMap() {
  const map = new Map();
  for (const rec of state.sourcing.records || []) {
    if (rec?.code) map.set(String(rec.code).toUpperCase(), rec);
  }
  return map;
}

function switchTab(tabId) {
  state.activeTab = tabId;
  dom.adminTabs.querySelectorAll('.admin-tab').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabId}`);
  });
}

function renderKpis() {
  const sourcingMap = getSourcingMap();
  const total = state.listings.length;
  const externalCount = state.listings.filter((i) => i.origin === 'external_owner').length;
  const leadsCount = (state.leads.leads || []).length;
  const activeTasksCount = (state.tasks.tasks || []).filter((t) => t.status !== 'مكتملة').length;
  const warnings = state.listings.filter((i) => {
    const res = validateListing(i, sourcingMap);
    return res.errors.length > 0 || res.warnings.length > 0;
  }).length;

  dom.kpiTotal.textContent = formatNumber(total);
  dom.kpiExternal.textContent = formatNumber(externalCount);
  dom.kpiLeads.textContent = formatNumber(leadsCount);
  dom.kpiTasks.textContent = formatNumber(activeTasksCount);
  dom.kpiWarnings.textContent = formatNumber(warnings);

  dom.tabCountListings.textContent = formatNumber(total);
  dom.tabCountLeads.textContent = formatNumber(leadsCount);
  dom.tabCountTasks.textContent = formatNumber((state.tasks.tasks || []).length);
  dom.tabCountInsights.textContent = formatNumber((state.insights.insights || []).length);
}

function getFilteredListings() {
  const q = normalizeArabic(state.filters.search);
  const sourcingMap = getSourcingMap();

  return state.listings.filter((item) => {
    const origin = item.origin || 'company';
    if (state.filters.origin !== 'all' && origin !== state.filters.origin) return false;
    if (state.filters.status !== 'all' && item.status !== state.filters.status) return false;

    const { errors, warnings } = validateListing(item, sourcingMap);
    if (state.filters.quality === 'warnings' && errors.length === 0 && warnings.length === 0) {
      return false;
    }
    if (state.filters.quality === 'notes' && !String(item.internalNotes || '').trim()) {
      return false;
    }

    if (q) {
      const rec = sourcingMap.get(String(item.code).toUpperCase());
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
          getOriginLabel(origin),
          rec?.platform || '',
          rec?.contactMethod || '',
          (item.features || []).join(' '),
        ].join(' ')
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderListingsTable() {
  renderKpis();
  const rows = getFilteredListings();
  const sourcingMap = getSourcingMap();
  dom.count.textContent = `عرض ${formatNumber(rows.length)} من أصل ${formatNumber(state.listings.length)} عرض`;

  if (!rows.length) {
    dom.tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;">لا توجد عروض مطابقة للتصفية الحالية.</td></tr>';
    return;
  }

  dom.tbody.innerHTML = rows
    .map((item) => {
      const validation = validateListing(item, sourcingMap);
      const isPub = item.published !== false;
      const origin = item.origin || 'company';
      const sourceRec = sourcingMap.get(String(item.code).toUpperCase());
      const ppmText = formatPricePerSqm(item.priceOmr, item.areaSqm);
      const statusOptions = ALLOWED_STATUSES.map(
        (st) => `<option value="${escapeHtml(st)}"${item.status === st ? ' selected' : ''}>${escapeHtml(st)}</option>`
      ).join('');

      const warningBadges = [...validation.errors, ...validation.warnings]
        .map((w) => `<div class="warning-pill">تنبيه: ${escapeHtml(w)}</div>`)
        .join('');

      const sourceBadge =
        origin === 'external_owner'
          ? `<div class="sourcing-pill">من المالك (${escapeHtml(sourceRec?.platform || 'خارجي')})${
              sourceRec?.originalAdUrl
                ? ` • <a href="${escapeHtml(sourceRec.originalAdUrl)}" target="_blank" rel="noopener noreferrer">الإعلان الرئيسي</a>`
                : ''
            }${sourceRec?.contactMethod ? ` • الوصول: ${escapeHtml(sourceRec.contactMethod)}` : ''}</div>`
          : '';

      return `
        <tr class="${isPub ? '' : 'is-hidden-row'}" data-code="${escapeHtml(item.code)}">
          <td><span class="code-badge">${escapeHtml(item.code)}</span></td>
          <td>
            <div class="listing-cell-title">${escapeHtml(item.title)}</div>
            <div class="listing-cell-sub">${escapeHtml(getOriginLabel(origin))} • ${escapeHtml(item.type || '')}${item.plotNumber ? ` • قطعة ${escapeHtml(item.plotNumber)}` : ''}${item.urgent ? ' • مالك مستعجل' : ''}</div>
            ${sourceBadge}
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

  dom.tbody.querySelectorAll('.row-status-select').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const target = state.listings.find((l) => l.code === sel.dataset.code);
      if (target) {
        target.status = e.target.value;
        target.updatedAt = todayIso();
        markDirty('listings');
        renderListingsTable();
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
        markDirty('listings');
        renderListingsTable();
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
      if (!window.confirm(`هل تريد حذف العرض ${code} نهائياً؟`)) return;
      state.listings = state.listings.filter((l) => l.code !== code);
      state.sourcing.records = (state.sourcing.records || []).filter((r) => r.code !== code);
      markDirty('listings');
      markDirty('sourcing');
      renderListingsTable();
      renderLeadsTable();
      showToast(`تم حذف العرض ${code}`);
    });
  });
}

function renderLeadsTable() {
  renderKpis();
  const leads = state.leads.leads || [];
  if (!leads.length) {
    dom.leadsBody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;">لا يوجد عملاء محتملون مسجلون حالياً.</td></tr>';
    return;
  }

  dom.leadsBody.innerHTML = leads
    .map((lead) => {
      const matches = matchListingsForLead(lead, state.listings, 3);
      const matchHtml = matches.length
        ? matches
            .map(
              (m) =>
                `<span class="match-chip" title="${escapeHtml(m.title)}">${escapeHtml(m.code)} (${escapeHtml(formatPrice(m.priceOmr))})</span>`
            )
            .join('')
        : '<span style="color:#6e7d90;font-size:0.82rem;">لا توجد مطابقة مباشرة</span>';

      const statusOptions = LEAD_STATUSES.map(
        (s) => `<option value="${escapeHtml(s)}"${lead.status === s ? ' selected' : ''}>${escapeHtml(s)}</option>`
      ).join('');

      return `
        <tr>
          <td><span class="code-badge">${escapeHtml(lead.id)}</span></td>
          <td>
            <div class="listing-cell-title">${escapeHtml(lead.name)}</div>
            <div class="listing-cell-sub">${escapeHtml(lead.sourcePlatform || '')} • ${escapeHtml(lead.foundByAgent || '')} • ${escapeHtml(lead.createdAt || '')}</div>
          </td>
          <td>
            <strong>${escapeHtml(lead.requestedRegion || '—')} (${escapeHtml(lead.requestedType || 'أرض سكنية')})</strong>
            <div class="listing-cell-sub">الميزانية: ${lead.budgetOmr ? escapeHtml(formatPrice(lead.budgetOmr)) : 'غير محددة'}</div>
            <div class="listing-cell-sub">${escapeHtml(lead.requirements || '')}</div>
          </td>
          <td>${matchHtml}</td>
          <td>
            <select class="mini-select lead-status-select" data-id="${escapeHtml(lead.id)}">${statusOptions}</select>
          </td>
          <td>
            ${
              lead.sourceUrl
                ? `<a href="${escapeHtml(lead.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">فتح المصدر</a>`
                : '—'
            }
          </td>
        </tr>
      `;
    })
    .join('');

  dom.leadsBody.querySelectorAll('.lead-status-select').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const target = (state.leads.leads || []).find((l) => l.id === sel.dataset.id);
      if (target) {
        target.status = e.target.value;
        markDirty('leads');
        showToast(`تم تحديث حالة العميل ${target.id} إلى «${target.status}»`);
      }
    });
  });
}

function renderAgentsAndTasks() {
  renderKpis();
  const agents = state.tasks.agents || [];
  dom.agentsOverview.innerHTML = agents
    .map(
      (ag) => `
      <article class="agent-card">
        <h3>${escapeHtml(ag.name)}</h3>
        <p>${escapeHtml(ag.role)}</p>
        <div class="listing-cell-sub">الملفات المسؤولة: <code>${escapeHtml((ag.owns || []).join(', '))}</code></div>
      </article>
    `
    )
    .join('');

  const tasks = state.tasks.tasks || [];
  const agentMap = new Map(agents.map((a) => [a.id, a.name]));
  const taskStatuses = ['نشطة', 'قيد التنفيذ', 'بانتظار التأكيد', 'مكتملة'];

  dom.tasksBody.innerHTML = tasks
    .map((task) => {
      const opts = taskStatuses
        .map(
          (st) => `<option value="${escapeHtml(st)}"${task.status === st ? ' selected' : ''}>${escapeHtml(st)}</option>`
        )
        .join('');
      return `
        <tr>
          <td><span class="code-badge">${escapeHtml(task.id)}</span></td>
          <td><strong>${escapeHtml(agentMap.get(task.agentId) || task.agentId)}</strong></td>
          <td>
            <div class="listing-cell-title">${escapeHtml(task.title)}</div>
            <div class="listing-cell-sub">${escapeHtml(task.criteria || '')}</div>
          </td>
          <td>${escapeHtml(task.priority || 'متوسطة')}</td>
          <td>
            <select class="mini-select task-status-select" data-id="${escapeHtml(task.id)}">${opts}</select>
          </td>
          <td class="listing-cell-sub">${escapeHtml(task.outputSummary || '—')}</td>
        </tr>
      `;
    })
    .join('');

  dom.tasksBody.querySelectorAll('.task-status-select').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const target = (state.tasks.tasks || []).find((t) => t.id === sel.dataset.id);
      if (target) {
        target.status = e.target.value;
        target.lastRunAt = todayIso();
        markDirty('tasks');
        renderKpis();
        showToast(`تم تحديث حالة المهمة ${target.id}`);
      }
    });
  });
}

function renderInsightsTable() {
  renderKpis();
  dom.insPulse.value = state.insights.marketPulse || '';
  const items = state.insights.insights || [];

  dom.insightsBody.innerHTML = items
    .map(
      (ins) => `
      <tr>
        <td><span class="code-badge">${escapeHtml(ins.id)}</span></td>
        <td>
          <div class="listing-cell-title">${escapeHtml(ins.title)}</div>
          <div class="listing-cell-sub">${escapeHtml(ins.summary)}</div>
        </td>
        <td>
          <strong>${escapeHtml(ins.region)}</strong>
          <div class="listing-cell-sub">${escapeHtml(ins.tag || '')}</div>
        </td>
        <td>${escapeHtml(ins.date || '')}</td>
        <td>
          <button type="button" class="btn btn-outline btn-sm del-ins-btn" data-id="${escapeHtml(ins.id)}" style="color:#c8102e;">حذف</button>
        </td>
      </tr>
    `
    )
    .join('');

  dom.insightsBody.querySelectorAll('.del-ins-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.insights.insights = (state.insights.insights || []).filter((i) => i.id !== btn.dataset.id);
      markDirty('insights');
      renderInsightsTable();
      showToast('تم حذف المعلومة العقارية');
    });
  });
}

function populateSocialForm() {
  const social = state.site?.social || {};
  dom.socIgEnabled.checked = Boolean(social.instagram?.enabled);
  dom.socIgHandle.value = social.instagram?.handle || '';
  dom.socIgUrl.value = social.instagram?.url || '';

  dom.socTwEnabled.checked = Boolean(social.twitter?.enabled);
  dom.socTwHandle.value = social.twitter?.handle || '';
  dom.socTwUrl.value = social.twitter?.url || '';

  dom.socFbEnabled.checked = Boolean(social.facebook?.enabled);
  dom.socFbHandle.value = social.facebook?.handle || '';
  dom.socFbUrl.value = social.facebook?.url || '';
}

function updatePpmPreview() {
  const ppm = calcPricePerSqm(dom.fPrice.value, dom.fArea.value);
  dom.fPpmPreview.textContent = ppm !== null ? `${formatNumber(ppm, 1)} ر.ع / م²` : 'أدخل السعر والمساحة للحساب';
}

function toggleExternalBox() {
  dom.extBox.hidden = dom.fOrigin.value !== 'external_owner';
}

function openModal(code = null) {
  dom.formErrors.classList.remove('visible');
  dom.formErrors.innerHTML = '';
  const sourcingMap = getSourcingMap();

  if (code) {
    const item = state.listings.find((l) => l.code === code);
    if (!item) return;
    const rec = sourcingMap.get(String(item.code).toUpperCase());
    state.editingOriginalCode = item.code;
    dom.modalTitle.textContent = `تعديل العرض ${item.code}`;
    dom.fCode.value = item.code;
    dom.fOrigin.value = item.origin || 'company';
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

    dom.fOwnerConfirmed.checked = Boolean(rec?.ownerDirectConfirmed ?? item.ownerDirect);
    dom.fAdUrl.value = rec?.originalAdUrl || '';
    dom.fAdPlatform.value = rec?.platform || 'إنستغرام';
    dom.fAdContact.value = rec?.contactMethod || '';
    dom.fAdEvidence.value = rec?.ownerVerificationEvidence || '';
  } else {
    state.editingOriginalCode = null;
    dom.modalTitle.textContent = 'إضافة عرض جديد';
    dom.form.reset();
    dom.fCode.value = generateNextCode(state.listings);
    dom.fOrigin.value = 'company';
    dom.fType.value = 'أرض سكنية';
    dom.fStatus.value = 'متاحة';
    dom.fPublished.checked = true;
    dom.fUrgent.checked = false;
    dom.fOwnerConfirmed.checked = false;
  }

  toggleExternalBox();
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
  const origin = dom.fOrigin.value;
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
    origin,
    ownerDirect: origin === 'external_owner' ? dom.fOwnerConfirmed.checked : true,
    updatedAt: todayIso(),
  };

  const tempSourcingMap = getSourcingMap();
  let newSourceRecord = null;
  if (origin === 'external_owner') {
    newSourceRecord = {
      code,
      originalAdUrl: dom.fAdUrl.value.trim(),
      platform: dom.fAdPlatform.value,
      ownerDirectConfirmed: dom.fOwnerConfirmed.checked,
      ownerVerificationEvidence: dom.fAdEvidence.value.trim(),
      contactMethod: dom.fAdContact.value.trim(),
      capturedAt: todayIso(),
      agentName: 'بوابة الوكلاء',
    };
    tempSourcingMap.set(code, newSourceRecord);
  }

  const { errors } = validateListing(candidate, tempSourcingMap);
  if (origin === 'external_owner' && !dom.fAdContact.value.trim()) {
    errors.push('يرجى إدخال طريقة الوصول لصاحب الإعلان الرئيسي');
  }

  const duplicate = state.listings.find(
    (l) => l.code.toUpperCase() === code && l.code !== state.editingOriginalCode
  );
  if (duplicate) errors.push(`الكود ${code} مستخدم بالفعل في عرض آخر`);

  if (errors.length) {
    dom.formErrors.innerHTML = errors.map((err) => `<div>• ${escapeHtml(err)}</div>`).join('');
    dom.formErrors.classList.add('visible');
    return;
  }

  if (state.editingOriginalCode) {
    const idx = state.listings.findIndex((l) => l.code === state.editingOriginalCode);
    if (idx !== -1) state.listings[idx] = candidate;
  } else {
    state.listings.push(candidate);
  }

  // Sync sourcing ledger
  state.sourcing.records = (state.sourcing.records || []).filter(
    (r) => r.code !== code && r.code !== state.editingOriginalCode
  );
  if (newSourceRecord) {
    state.sourcing.records.push(newSourceRecord);
    markDirty('sourcing');
  }

  markDirty('listings');
  closeModal();
  renderListingsTable();
  renderLeadsTable();
  showToast(`تم حفظ العرض ${candidate.code}`);
}

function downloadJson() {
  const payload = { schemaVersion: 1, updatedAt: todayIso(), listings: state.listings };
  const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'listings.json';
  a.click();
  URL.revokeObjectURL(url);
  showToast('تم تنزيل ملف listings.json');
}

function copyJson() {
  const payload = { schemaVersion: 1, updatedAt: todayIso(), listings: state.listings };
  navigator.clipboard
    .writeText(JSON.stringify(payload, null, 2))
    .then(() => showToast('تم نسخ JSON إلى الحافظة'))
    .catch(() => showToast('تعذر النسخ التلقائي — استخدم زر التنزيل'));
}

function exportCsv() {
  const sourcingMap = getSourcingMap();
  const headers = [
    'الكود',
    'العنوان',
    'مصدر العرض',
    'الولاية',
    'المرحلة',
    'رقم القطعة',
    'النوع',
    'المساحة',
    'السعر (ر.ع)',
    'سعر المتر',
    'الحالة',
    'منشور',
    'رابط الإعلان الرئيسي',
    'طريقة الوصول',
    'ملاحظات داخلية',
  ];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(',')];
  for (const item of state.listings) {
    const rec = sourcingMap.get(String(item.code).toUpperCase());
    lines.push(
      [
        item.code,
        item.title,
        getOriginLabel(item.origin || 'company'),
        item.region,
        item.subArea,
        item.plotNumber,
        item.type,
        item.areaSqm ?? '',
        item.priceOmr,
        calcPricePerSqm(item.priceOmr, item.areaSqm) ?? '',
        item.status,
        item.published !== false ? 'نعم' : 'لا',
        rec?.originalAdUrl || '',
        rec?.contactMethod || '',
        item.internalNotes || '',
      ]
        .map(esc)
        .join(',')
    );
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `alafaq-listings-${todayIso()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('تم تصدير ملف Excel (CSV)');
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

async function putGitHubFile({ owner, repo, branch, token, path, contentObj, commitMsg }) {
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  let sha = undefined;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const existing = await getRes.json();
    sha = existing.sha;
  } else if (getRes.status !== 404) {
    const errBody = await getRes.json().catch(() => ({}));
    throw new Error(`${path}: ${errBody.message || `HTTP ${getRes.status}`}`);
  }

  const contentStr = JSON.stringify(contentObj, null, 2) + '\n';
  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: `${commitMsg} (${path})`,
      content: utf8ToBase64(contentStr),
      branch,
      sha,
    }),
  });
  if (!putRes.ok) {
    const errBody = await putRes.json().catch(() => ({}));
    throw new Error(`${path}: ${errBody.message || `HTTP ${putRes.status}`}`);
  }
}

async function publishToGitHub() {
  const owner = dom.ghOwner.value.trim();
  const repo = dom.ghRepo.value.trim();
  const branch = dom.ghBranch.value.trim() || 'main';
  const token = dom.ghToken.value.trim();
  const commitMsg = dom.ghCommitMsg.value.trim() || `تحديث بيانات الآفاق العقارية (${todayIso()})`;

  if (!owner || !repo || !token) {
    dom.publishStatus.className = 'publish-status err';
    dom.publishStatus.textContent = 'يرجى إدخال المالك والمستودع ورمز GitHub Token أولاً.';
    return;
  }

  const sourcingMap = getSourcingMap();
  for (const item of state.listings) {
    const res = validateListing(item, sourcingMap);
    if (res.errors.length) {
      dom.publishStatus.className = 'publish-status err';
      dom.publishStatus.textContent = `أصلح الخطأ أولاً في ${item.code}: ${res.errors[0]}`;
      return;
    }
  }

  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore
  }

  const filesToPublish = state.dirtyFiles.size ? Array.from(state.dirtyFiles) : ['listings'];
  const fileConfig = {
    listings: {
      path: state.site?.github?.listingsPath || 'data/listings.json',
      contentObj: { schemaVersion: 1, updatedAt: todayIso(), listings: state.listings },
    },
    sourcing: {
      path: state.site?.github?.sourcingPath || 'data/internal/sourcing.json',
      contentObj: { ...state.sourcing, updatedAt: todayIso() },
    },
    leads: {
      path: state.site?.github?.leadsPath || 'data/internal/leads.json',
      contentObj: { ...state.leads, updatedAt: todayIso() },
    },
    tasks: {
      path: state.site?.github?.tasksPath || 'data/internal/agent-tasks.json',
      contentObj: { ...state.tasks, updatedAt: todayIso() },
    },
    insights: {
      path: state.site?.github?.insightsPath || 'data/market-insights.json',
      contentObj: { ...state.insights, updatedAt: todayIso() },
    },
    site: {
      path: state.site?.github?.sitePath || 'data/site.json',
      contentObj: state.site,
    },
  };

  dom.publishGithubBtn.disabled = true;
  dom.publishStatus.className = 'publish-status';
  dom.publishStatus.textContent = `جاري نشر (${filesToPublish.length}) ملف إلى GitHub...`;

  try {
    for (const key of filesToPublish) {
      const cfg = fileConfig[key];
      if (!cfg) continue;
      await putGitHubFile({ owner, repo, branch, token, path: cfg.path, contentObj: cfg.contentObj, commitMsg });
    }
    state.dirtyFiles.clear();
    markDirty(null);
    dom.publishStatus.className = 'publish-status ok';
    dom.publishStatus.textContent = 'تم نشر جميع التعديلات بنجاح إلى GitHub Pages!';
    showToast('تم النشر بنجاح إلى GitHub');
  } catch (err) {
    dom.publishStatus.className = 'publish-status err';
    dom.publishStatus.textContent = `تعذر النشر: ${err.message}`;
  } finally {
    dom.publishGithubBtn.disabled = false;
  }
}

function bindEvents() {
  dom.adminTabs.querySelectorAll('.admin-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  dom.bannerGotoPublish.addEventListener('click', () => switchTab('settings'));

  dom.search.addEventListener('input', (e) => {
    state.filters.search = e.target.value;
    renderListingsTable();
  });
  dom.filterOrigin.addEventListener('change', (e) => {
    state.filters.origin = e.target.value;
    renderListingsTable();
  });
  dom.filterStatus.addEventListener('change', (e) => {
    state.filters.status = e.target.value;
    renderListingsTable();
  });
  dom.filterQuality.addEventListener('change', (e) => {
    state.filters.quality = e.target.value;
    renderListingsTable();
  });
  dom.resetBtn.addEventListener('click', () => {
    state.filters = { search: '', origin: 'all', status: 'all', quality: 'all' };
    dom.search.value = '';
    dom.filterOrigin.value = 'all';
    dom.filterStatus.value = 'all';
    dom.filterQuality.value = 'all';
    renderListingsTable();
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

  dom.fOrigin.addEventListener('change', toggleExternalBox);
  dom.fArea.addEventListener('input', updatePpmPreview);
  dom.fPrice.addEventListener('input', updatePpmPreview);
  dom.form.addEventListener('submit', handleSaveListing);

  // Leads form
  dom.leadForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const newLead = {
      id: generateNextId(state.leads.leads, 'LEAD', 'id'),
      name: document.getElementById('l-name').value.trim(),
      sourcePlatform: document.getElementById('l-platform').value,
      sourceUrl: document.getElementById('l-url').value.trim(),
      contactHint: '',
      requestedRegion: document.getElementById('l-region').value.trim(),
      requestedType: document.getElementById('l-type').value,
      budgetOmr: Number(document.getElementById('l-budget').value) || 0,
      requirements: document.getElementById('l-req').value.trim(),
      status: 'جديد',
      foundByAgent: 'بوابة الوكلاء',
      createdAt: todayIso(),
      notes: '',
    };
    state.leads.leads.unshift(newLead);
    markDirty('leads');
    dom.leadForm.reset();
    renderLeadsTable();
    showToast(`تم تسجيل العميل المحتمل ${newLead.id}`);
  });

  // Agent tasks form
  dom.taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const agentId = document.getElementById('t-agent').value;
    const typeMap = {
      'agent-sourcing': 'sourcing',
      'agent-leads': 'leads',
      'agent-market': 'market',
      'agent-qa': 'qa',
    };
    const newTask = {
      id: generateNextId(state.tasks.tasks, 'TASK', 'id'),
      agentId,
      type: typeMap[agentId] || 'sourcing',
      title: document.getElementById('t-title').value.trim(),
      criteria: document.getElementById('t-criteria').value.trim(),
      channels: ['إنستغرام', 'إكس (تويتر)', 'فيسبوك'],
      priority: document.getElementById('t-priority').value,
      status: 'نشطة',
      lastRunAt: todayIso(),
      outputSummary: 'مهمة جديدة بانتظار تنفيذ الوكيل',
    };
    state.tasks.tasks.unshift(newTask);
    markDirty('tasks');
    dom.taskForm.reset();
    renderAgentsAndTasks();
    showToast(`تم إسناد المهمة ${newTask.id}`);
  });

  // Insights form & pulse
  dom.insPulse.addEventListener('change', () => {
    state.insights.marketPulse = dom.insPulse.value.trim();
    markDirty('insights');
  });
  dom.insightForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const newIns = {
      id: generateNextId(state.insights.insights, 'INS', 'id'),
      title: document.getElementById('ins-title').value.trim(),
      region: document.getElementById('ins-region').value.trim(),
      tag: document.getElementById('ins-tag').value,
      summary: document.getElementById('ins-summary').value.trim(),
      date: todayIso(),
      agentName: document.getElementById('ins-agent').value.trim() || 'وكيل السوق العقاري',
      published: true,
    };
    state.insights.insights.unshift(newIns);
    markDirty('insights');
    dom.insightForm.reset();
    document.getElementById('ins-agent').value = 'وكيل السوق العقاري';
    renderInsightsTable();
    showToast(`تمت إضافة المعلومة العقارية ${newIns.id}`);
  });

  // Social settings save
  dom.saveSocialBtn.addEventListener('click', () => {
    if (!state.site) return;
    state.site.social = {
      instagram: {
        enabled: dom.socIgEnabled.checked && Boolean(dom.socIgUrl.value.trim()),
        label: 'إنستغرام',
        handle: dom.socIgHandle.value.trim(),
        url: dom.socIgUrl.value.trim(),
      },
      twitter: {
        enabled: dom.socTwEnabled.checked && Boolean(dom.socTwUrl.value.trim()),
        label: 'إكس (تويتر)',
        handle: dom.socTwHandle.value.trim(),
        url: dom.socTwUrl.value.trim(),
      },
      facebook: {
        enabled: dom.socFbEnabled.checked && Boolean(dom.socFbUrl.value.trim()),
        label: 'فيسبوك',
        handle: dom.socFbHandle.value.trim(),
        url: dom.socFbUrl.value.trim(),
      },
    };
    if (state.site.social.instagram.url) {
      state.site.instagram = {
        handle: state.site.social.instagram.handle,
        url: state.site.social.instagram.url,
      };
    }
    markDirty('site');
    showToast('تم حفظ إعدادات حسابات التواصل — اضغط «نشر جميع التعديلات الآن» لتفعيلها على الموقع');
  });

  dom.downloadJsonBtn.addEventListener('click', downloadJson);
  dom.bannerDownloadBtn.addEventListener('click', downloadJson);
  dom.boxDownloadBtn.addEventListener('click', downloadJson);
  dom.copyJsonBtn.addEventListener('click', copyJson);
  dom.exportCsvBtn.addEventListener('click', exportCsv);
  dom.importJsonInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const list = Array.isArray(parsed) ? parsed : parsed.listings;
        if (!Array.isArray(list)) throw new Error('صيغة JSON غير صحيحة');
        state.listings = list;
        markDirty('listings');
        renderListingsTable();
        showToast(`تم استيراد ${list.length} عرضاً`);
      } catch (err) {
        showToast(`فشل الاستيراد: ${err.message}`);
      }
      dom.importJsonInput.value = '';
    };
    reader.readAsText(file, 'utf-8');
  });

  dom.runValidationBtn.addEventListener('click', () => {
    const sourcingMap = getSourcingMap();
    let errs = 0;
    let warns = 0;
    for (const item of state.listings) {
      const r = validateListing(item, sourcingMap);
      errs += r.errors.length;
      warns += r.warnings.length;
    }
    switchTab('listings');
    state.filters.quality = 'warnings';
    dom.filterQuality.value = 'warnings';
    renderListingsTable();
    showToast(`نتيجة الفحص: ${errs} أخطاء و${warns} تنبيهات جودة`);
  });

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
}

async function init() {
  bindEvents();
  try {
    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (savedToken) dom.ghToken.value = savedToken;
  } catch {
    // ignore
  }

  const v = `?v=${Date.now()}`;
  try {
    const [siteRes, listRes, srcRes, leadsRes, tasksRes, insRes] = await Promise.all([
      fetch(`data/site.json${v}`),
      fetch(`data/listings.json${v}`),
      fetch(`data/internal/sourcing.json${v}`),
      fetch(`data/internal/leads.json${v}`),
      fetch(`data/internal/agent-tasks.json${v}`),
      fetch(`data/market-insights.json${v}`),
    ]);

    state.site = await siteRes.json();
    const listPayload = await listRes.json();
    state.listings = Array.isArray(listPayload.listings) ? listPayload.listings : [];
    if (srcRes.ok) state.sourcing = await srcRes.json();
    if (leadsRes.ok) state.leads = await leadsRes.json();
    if (tasksRes.ok) state.tasks = await tasksRes.json();
    if (insRes.ok) state.insights = await insRes.json();

    if (state.site?.github) {
      dom.ghOwner.value = state.site.github.owner || dom.ghOwner.value;
      dom.ghRepo.value = state.site.github.repo || dom.ghRepo.value;
      dom.ghBranch.value = state.site.github.branch || dom.ghBranch.value;
    }

    populateSocialForm();
    renderListingsTable();
    renderLeadsTable();
    renderAgentsAndTasks();
    renderInsightsTable();
  } catch (err) {
    console.error(err);
    dom.tbody.innerHTML = '<tr><td colspan="8" style="color:#c8102e;padding:24px;">تعذر تحميل ملفات البيانات.</td></tr>';
  }
}

init();
