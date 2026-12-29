import {
  LISTING_CATEGORIES,
  buildPriceGuide,
  buildWhatsAppUrl,
  calcPricePerSqm,
  escapeHtml,
  formatNumber,
  formatPrice,
  formatPricePerSqm,
  getListingCategory,
  getOriginLabel,
  normalizeArabic,
} from './shared.js';

const state = {
  site: null,
  listings: [],
  insights: null,
  updatedAt: '',
  search: '',
  category: 'all',
  region: 'all',
  origin: 'all',
  budget: 'all',
  status: 'active',
  sort: 'code-desc',
  quick: 'all',
  highlightCode: null,
};

const dom = {
  brandFirst: document.getElementById('brand-first'),
  brandAccent: document.getElementById('brand-accent'),
  heroTagline: document.getElementById('hero-tagline'),
  heroContacts: document.getElementById('hero-contacts'),
  heroSocial: document.getElementById('hero-social'),
  navWhatsapp: document.getElementById('nav-whatsapp'),
  statActive: document.getElementById('stat-active'),
  statUpdated: document.getElementById('stat-updated'),
  statMinPrice: document.getElementById('stat-min-price'),
  statRegions: document.getElementById('stat-regions'),
  statMinPpm: document.getElementById('stat-min-ppm'),
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('search-clear'),
  resetFilters: document.getElementById('reset-filters'),
  filterRegion: document.getElementById('filter-region'),
  filterOrigin: document.getElementById('filter-origin'),
  filterBudget: document.getElementById('filter-budget'),
  filterStatus: document.getElementById('filter-status'),
  sortBy: document.getElementById('sort-by'),
  quickChips: document.getElementById('quick-chips'),
  categoryTabs: document.getElementById('category-tabs'),
  resultsCount: document.getElementById('results-count'),
  listingsGrid: document.getElementById('listings-grid'),
  insightsUpdated: document.getElementById('insights-updated'),
  marketPulse: document.getElementById('market-pulse'),
  insightsGrid: document.getElementById('insights-grid'),
  priceGuideBody: document.getElementById('price-guide-body'),
  requestForm: document.getElementById('request-form'),
  reqRegion: document.getElementById('req-region'),
  reqSubarea: document.getElementById('req-subarea'),
  reqType: document.getElementById('req-type'),
  reqBudget: document.getElementById('req-budget'),
  reqNotes: document.getElementById('req-notes'),
  reqPhone: document.getElementById('req-phone'),
  footerBrand: document.getElementById('footer-brand'),
  footerYear: document.getElementById('footer-year'),
  footerLinks: document.getElementById('footer-links'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 2600);
}

function getPublicListings() {
  return state.listings.filter((item) => item.published !== false);
}

function parseCodeNumber(code) {
  const m = String(code || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

function socialIconSvg(key) {
  if (key === 'instagram') {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.5" cy="6.5" r="1"></circle></svg>';
  }
  if (key === 'twitter') {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  }
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.1V11H7.7v3h2.6v8h3.2z"/></svg>';
}

function getActiveSocialChannels(site) {
  const social = site?.social || {};
  const orderedKeys = ['instagram', 'twitter', 'facebook'];
  const list = [];
  for (const key of orderedKeys) {
    const entry = social[key];
    if (entry && entry.enabled && entry.url) {
      list.push({ key, ...entry });
    }
  }
  if (list.length === 0 && site?.instagram?.url) {
    list.push({
      key: 'instagram',
      label: 'إنستغرام',
      handle: site.instagram.handle || '@alafaq_realest',
      url: site.instagram.url,
    });
  }
  return list;
}

function renderSiteConfig() {
  const site = state.site;
  if (!site) return;

  if (site.brandFirst) dom.brandFirst.textContent = site.brandFirst;
  if (site.brandAccent) dom.brandAccent.textContent = site.brandAccent;
  if (site.tagline) dom.heroTagline.textContent = site.tagline;
  if (site.footerNote) dom.footerBrand.textContent = site.footerNote;
  if (site.year) dom.footerYear.textContent = ` © ${site.year}`;

  const primaryWa = site.whatsapp?.primary || '96898088899';
  dom.navWhatsapp.href = buildWhatsAppUrl(primaryWa, 'السلام عليكم، أود الاستفسار عن عروض الآفاق العقارية.');

  const contactChips = (site.phones || []).map(
    (phone) =>
      `<a href="tel:${escapeHtml(phone.tel)}" class="contact-chip">اتصال: <span class="ltr">${escapeHtml(phone.display)}</span></a>`
  );
  if (contactChips.length > 0) {
    dom.heroContacts.innerHTML = contactChips.join('');
  }

  const socials = getActiveSocialChannels(site);
  dom.heroSocial.innerHTML = socials
    .map(
      (s) => `
      <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="social-btn">
        ${socialIconSvg(s.key)}
        <span>${escapeHtml(s.label)}</span>
        ${s.handle ? `<span class="ltr" style="opacity:0.85;">${escapeHtml(s.handle)}</span>` : ''}
      </a>
    `
    )
    .join('');

  const footerItems = [];
  for (const phone of site.phones || []) {
    footerItems.push(`<a href="tel:${escapeHtml(phone.tel)}">${escapeHtml(phone.display)}</a>`);
  }
  for (const s of socials) {
    footerItems.push(
      `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} ${s.handle ? escapeHtml(s.handle) : ''}</a>`
    );
  }
  footerItems.push('<a href="admin.html">بوابة إدارة الوكلاء</a>');
  dom.footerLinks.innerHTML = footerItems.join('');

  if (site.phones?.length) {
    dom.reqPhone.innerHTML = site.phones
      .map(
        (p) =>
          `<option value="${escapeHtml(p.whatsapp || primaryWa)}">${escapeHtml(p.display)} (${escapeHtml(p.label)})</option>`
      )
      .join('');
  }
}

function renderStats() {
  const publicItems = getPublicListings().filter((i) => i.status !== 'مباعة');
  const prices = publicItems.map((i) => Number(i.priceOmr)).filter((n) => n > 0);
  const ppms = publicItems.map((i) => calcPricePerSqm(i.priceOmr, i.areaSqm)).filter((n) => n !== null);
  const regions = new Set(
    publicItems.map((i) => i.region).filter((r) => r && r !== 'غير محددة' && r !== 'أخرى')
  );

  dom.statActive.textContent = formatNumber(publicItems.length);
  dom.statUpdated.textContent = state.updatedAt ? `آخر تحديث: ${state.updatedAt}` : 'محدّث باستمرار';
  dom.statMinPrice.textContent = prices.length ? formatNumber(Math.min(...prices)) : '—';
  dom.statRegions.textContent = formatNumber(regions.size);
  dom.statMinPpm.textContent = ppms.length ? `${formatNumber(Math.min(...ppms), 1)} ر.ع` : '—';
}

function populateFilterOptions() {
  const publicItems = getPublicListings();
  const regions = Array.from(
    new Set(publicItems.map((i) => i.region).filter((r) => r && r !== 'غير محددة'))
  ).sort((a, b) => a.localeCompare(b, 'ar'));

  dom.filterRegion.innerHTML =
    '<option value="all">جميع المناطق</option>' +
    regions.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
}

function renderCategoryTabs() {
  const activeItems = getPublicListings().filter((i) => i.status !== 'مباعة');
  const counts = { all: activeItems.length };
  for (const item of activeItems) {
    const cat = getListingCategory(item);
    counts[cat] = (counts[cat] || 0) + 1;
  }

  dom.categoryTabs.innerHTML = LISTING_CATEGORIES.map(
    (cat) => `
      <button type="button" role="tab" aria-selected="${state.category === cat.id}" class="cat-tab${state.category === cat.id ? ' active' : ''}" data-category="${escapeHtml(cat.id)}">
        <span>${escapeHtml(cat.label)}</span>
        <span class="cat-count">${formatNumber(counts[cat.id] || 0)}</span>
      </button>
    `
  ).join('');

  dom.categoryTabs.querySelectorAll('.cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.category;
      renderCategoryTabs();
      renderListings();
    });
  });
}

function getFilteredListings() {
  const q = normalizeArabic(state.search);

  let items = getPublicListings().filter((item) => {
    if (state.status === 'active') {
      if (item.status === 'مباعة') return false;
    } else if (item.status !== state.status) {
      return false;
    }

    if (state.category !== 'all' && getListingCategory(item) !== state.category) {
      return false;
    }

    if (state.region !== 'all' && item.region !== state.region) {
      return false;
    }

    const itemOrigin = item.origin || 'company';
    if (state.origin !== 'all' && itemOrigin !== state.origin) {
      return false;
    }

    if (state.budget !== 'all') {
      const [minStr, maxStr] = state.budget.split('-');
      const min = Number(minStr);
      const max = Number(maxStr);
      const price = Number(item.priceOmr) || 0;
      if (price < min || price > max) return false;
    }

    if (state.quick === 'urgent' && !item.urgent) return false;
    if (state.quick === 'corner') {
      const text = normalizeArabic(`${item.title} ${(item.features || []).join(' ')}`);
      if (!text.includes('كونر') && !text.includes('زاويه')) return false;
    }
    if (state.quick === 'under10k' && (Number(item.priceOmr) || Infinity) >= 10000) return false;
    if (state.quick === 'external_owner' && itemOrigin !== 'external_owner') return false;

    if (q) {
      const haystack = normalizeArabic(
        [
          item.code,
          item.title,
          item.region,
          item.subArea,
          item.plotNumber,
          item.type,
          item.status,
          getOriginLabel(itemOrigin),
          (item.features || []).join(' '),
        ].join(' ')
      );
      const tokens = q.split(' ').filter(Boolean);
      for (const token of tokens) {
        if (!haystack.includes(token)) return false;
      }
    }

    return true;
  });

  items = items.slice().sort((a, b) => {
    switch (state.sort) {
      case 'price-asc':
        return (Number(a.priceOmr) || Infinity) - (Number(b.priceOmr) || Infinity);
      case 'price-desc':
        return (Number(b.priceOmr) || 0) - (Number(a.priceOmr) || 0);
      case 'ppm-asc': {
        const ppmA = calcPricePerSqm(a.priceOmr, a.areaSqm) ?? Infinity;
        const ppmB = calcPricePerSqm(b.priceOmr, b.areaSqm) ?? Infinity;
        return ppmA - ppmB;
      }
      case 'area-desc':
        return (Number(b.areaSqm) || 0) - (Number(a.areaSqm) || 0);
      case 'code-desc':
      default:
        return parseCodeNumber(b.code) - parseCodeNumber(a.code);
    }
  });

  return items;
}

function getStatusClass(status) {
  if (status === 'متاحة') return 'status-available';
  if (status === 'تحت المعاينة') return 'status-review';
  return 'status-reserved';
}

function renderListings() {
  const items = getFilteredListings();
  const totalActive = getPublicListings().filter((i) => i.status !== 'مباعة').length;
  const currency = state.site?.currency || 'ر.ع';
  const waPhone = state.site?.whatsapp?.primary || '96898088899';

  dom.resultsCount.textContent = `عرض ${formatNumber(items.length)} من أصل ${formatNumber(totalActive)} عرض`;

  if (items.length === 0) {
    dom.listingsGrid.innerHTML = `
      <div class="empty-state">
        <h3>لا توجد عروض مطابقة للتصفية الحالية</h3>
        <p>جرّب تعديل كلمات البحث أو الفلاتر، أو أرسل طلبك عبر نموذج «اطلب أرضك» وسنبحث لك عن الأنسب من الملاك مباشرة.</p>
        <button type="button" id="empty-reset-btn" class="btn btn-primary">عرض جميع العروض</button>
      </div>
    `;
    const btn = document.getElementById('empty-reset-btn');
    if (btn) btn.addEventListener('click', () => resetAllFilters(true));
    return;
  }

  dom.listingsGrid.innerHTML = items
    .map((item) => {
      const ppmText = formatPricePerSqm(item.priceOmr, item.areaSqm, currency);
      const areaText = item.areaSqm ? `${formatNumber(item.areaSqm)} م²` : 'عند التواصل';
      const locationParts = [];
      if (item.region && item.region !== 'غير محددة') locationParts.push(item.region);
      if (item.subArea && item.subArea !== 'غير محددة' && item.subArea !== item.region) {
        locationParts.push(item.subArea);
      }
      const locationStr = locationParts.length ? locationParts.join(' • ') : 'سلطنة عُمان';

      const waMessage = `السلام عليكم، أستفسر عن العرض ${item.code} — ${item.title} (السعر: ${formatPrice(item.priceOmr, currency)})`;
      const waHref = buildWhatsAppUrl(waPhone, waMessage);
      const isHighlighted =
        state.highlightCode && normalizeArabic(item.code) === normalizeArabic(state.highlightCode);

      const itemOrigin = item.origin || 'company';
      const originClass = itemOrigin === 'external_owner' ? 'origin-external' : 'origin-company';

      const tags = [];
      if (item.type) tags.push(item.type);
      if (item.plotNumber) tags.push(`قطعة ${item.plotNumber}`);
      for (const feat of item.features || []) {
        if (feat && !tags.includes(feat)) tags.push(feat);
      }

      return `
        <article class="property-card${isHighlighted ? ' highlighted' : ''}" data-code="${escapeHtml(item.code)}">
          <div class="card-top">
            <span class="code-badge">${escapeHtml(item.code)}</span>
            <div class="badges-right">
              ${item.urgent ? '<span class="urgent-badge">مالك مستعجل</span>' : ''}
              <span class="status-badge ${getStatusClass(item.status)}">${escapeHtml(item.status)}</span>
            </div>
          </div>

          <div>
            <h3 class="card-heading">${escapeHtml(item.title)}</h3>
            <p class="card-location">
              <span>${escapeHtml(locationStr)}</span>
              <span class="origin-pill ${originClass}">${escapeHtml(getOriginLabel(itemOrigin))}</span>
            </p>
          </div>

          <div class="card-metrics">
            <div class="metric-item">
              <span class="metric-label">المساحة</span>
              <span class="metric-value">${escapeHtml(areaText)}</span>
            </div>
            <div class="metric-item">
              <span class="metric-label">سعر المتر</span>
              <span class="metric-value">${escapeHtml(ppmText || '—')}</span>
            </div>
          </div>

          ${
            tags.length
              ? `<div class="card-tags">${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>`
              : ''
          }

          <div class="card-footer">
            <div class="price-row">
              <span class="price-main">${escapeHtml(formatPrice(item.priceOmr, currency))}</span>
              <span class="price-type">${escapeHtml(item.type || '')}</span>
            </div>
            <div class="card-actions">
              <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp">
                استفسر واتساب
              </a>
              <button type="button" class="icon-btn share-btn" data-code="${escapeHtml(item.code)}" title="نسخ رابط وتفاصيل العرض" aria-label="مشاركة العرض ${escapeHtml(item.code)}">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <circle cx="18" cy="5" r="3"></circle>
                  <circle cx="6" cy="12" r="3"></circle>
                  <circle cx="18" cy="19" r="3"></circle>
                  <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"></path>
                </svg>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  dom.listingsGrid.querySelectorAll('.share-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleShare(btn.dataset.code));
  });
}

function renderMarketInsights() {
  const data = state.insights;
  if (!data) return;

  if (data.updatedAt) {
    dom.insightsUpdated.textContent = `تحديث السوق: ${data.updatedAt}`;
  }
  if (data.marketPulse) {
    dom.marketPulse.textContent = data.marketPulse;
    dom.marketPulse.hidden = false;
  }

  const publishedInsights = (data.insights || []).filter((i) => i.published !== false);
  dom.insightsGrid.innerHTML = publishedInsights
    .map(
      (ins) => `
      <article class="insight-card">
        <div class="insight-meta">
          <span class="insight-tag">${escapeHtml(ins.tag || 'تحديث عقاري')}</span>
          <span>${escapeHtml(ins.region || '')} • ${escapeHtml(ins.date || '')}</span>
        </div>
        <h3>${escapeHtml(ins.title)}</h3>
        <p>${escapeHtml(ins.summary)}</p>
      </article>
    `
    )
    .join('');
}

function handleShare(code) {
  const item = state.listings.find((l) => l.code === code);
  if (!item) return;

  const url = new URL(window.location.href);
  url.searchParams.set('code', item.code);
  const currency = state.site?.currency || 'ر.ع';
  const shareText = `${item.code} — ${item.title} | ${formatPrice(item.priceOmr, currency)} | ${url.toString()}`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(shareText)
      .then(() => showToast(`تم نسخ رابط وتفاصيل العرض ${item.code}`))
      .catch(() => showToast(`رابط العرض: ${item.code}`));
  } else {
    showToast(`كود العرض: ${item.code}`);
  }
}

function renderPriceGuide() {
  const rows = buildPriceGuide(state.listings);
  const currency = state.site?.currency || 'ر.ع';

  if (!rows.length) {
    dom.priceGuideBody.innerHTML = '<tr><td colspan="7">لا توجد بيانات كافية لحساب دليل سعر المتر حالياً.</td></tr>';
    return;
  }

  dom.priceGuideBody.innerHTML = rows
    .map(
      (row) => `
      <tr>
        <td><strong>${escapeHtml(row.area)}</strong></td>
        <td>${escapeHtml(row.region || '—')}</td>
        <td>${formatNumber(row.count)}</td>
        <td>${formatNumber(row.minPpm, 1)} ${escapeHtml(currency)}</td>
        <td class="ppm-highlight">${formatNumber(row.avgPpm, 1)} ${escapeHtml(currency)}</td>
        <td>${formatNumber(row.maxPpm, 1)} ${escapeHtml(currency)}</td>
        <td>
          <button type="button" class="btn btn-outline btn-sm guide-filter-btn" data-area="${escapeHtml(row.area)}">
            عرض العروض
          </button>
        </td>
      </tr>
    `
    )
    .join('');

  dom.priceGuideBody.querySelectorAll('.guide-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      resetAllFilters(false);
      state.search = btn.dataset.area || '';
      dom.searchInput.value = state.search;
      dom.searchClear.classList.toggle('visible', Boolean(state.search));
      renderListings();
      document.getElementById('listings').scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function resetAllFilters(shouldRender = true) {
  state.search = '';
  state.category = 'all';
  state.region = 'all';
  state.origin = 'all';
  state.budget = 'all';
  state.status = 'active';
  state.sort = 'code-desc';
  state.quick = 'all';
  state.highlightCode = null;

  dom.searchInput.value = '';
  dom.searchClear.classList.remove('visible');
  dom.filterRegion.value = 'all';
  dom.filterOrigin.value = 'all';
  dom.filterBudget.value = 'all';
  dom.filterStatus.value = 'active';
  dom.sortBy.value = 'code-desc';

  dom.quickChips.querySelectorAll('.chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.quick === 'all');
  });

  renderCategoryTabs();
  if (shouldRender) renderListings();
}

function bindEvents() {
  dom.searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    dom.searchClear.classList.toggle('visible', Boolean(state.search));
    renderListings();
  });

  dom.searchClear.addEventListener('click', () => {
    state.search = '';
    dom.searchInput.value = '';
    dom.searchClear.classList.remove('visible');
    renderListings();
    dom.searchInput.focus();
  });

  dom.filterRegion.addEventListener('change', (e) => {
    state.region = e.target.value;
    renderListings();
  });

  dom.filterOrigin.addEventListener('change', (e) => {
    state.origin = e.target.value;
    renderListings();
  });

  dom.filterBudget.addEventListener('change', (e) => {
    state.budget = e.target.value;
    renderListings();
  });

  dom.filterStatus.addEventListener('change', (e) => {
    state.status = e.target.value;
    renderListings();
  });

  dom.sortBy.addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderListings();
  });

  dom.resetFilters.addEventListener('click', () => resetAllFilters(true));

  dom.quickChips.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.quick = chip.dataset.quick;
      dom.quickChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      renderListings();
    });
  });

  dom.requestForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const region = dom.reqRegion.value.trim();
    const subArea = dom.reqSubarea.value.trim();
    const type = dom.reqType.value;
    const budget = dom.reqBudget.value.trim();
    const notes = dom.reqNotes.value.trim();
    const targetPhone = dom.reqPhone.value || state.site?.whatsapp?.primary || '96898088899';

    if (!region || !budget) {
      showToast('يرجى إدخال المنطقة والميزانية التقريبية');
      return;
    }

    const lines = [
      'السلام عليكم، لدي طلب عقار عبر موقع الآفاق العقارية:',
      `• الولاية/المنطقة: ${region}`,
      subArea ? `• المرحلة/المربع: ${subArea}` : null,
      `• نوع العقار: ${type}`,
      `• الميزانية: ${budget}`,
      notes ? `• ملاحظات إضافية: ${notes}` : null,
    ].filter(Boolean);

    const waUrl = buildWhatsAppUrl(targetPhone, lines.join('\n'));
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    showToast('تم تجهيز طلبك وفتح واتساب');
  });
}

async function init() {
  bindEvents();

  const params = new URLSearchParams(window.location.search);
  const codeParam = params.get('code');
  if (codeParam) {
    state.highlightCode = codeParam.trim();
    state.search = codeParam.trim();
    dom.searchInput.value = state.search;
    dom.searchClear.classList.add('visible');
  }

  try {
    const cacheBust = `?v=${Date.now()}`;
    const [siteRes, listingsRes, insightsRes] = await Promise.all([
      fetch(`data/site.json${cacheBust}`),
      fetch(`data/listings.json${cacheBust}`),
      fetch(`data/market-insights.json${cacheBust}`),
    ]);

    if (!siteRes.ok || !listingsRes.ok) {
      throw new Error('تعذر تحميل ملفات البيانات');
    }

    state.site = await siteRes.json();
    const listingsPayload = await listingsRes.json();
    state.listings = Array.isArray(listingsPayload.listings) ? listingsPayload.listings : [];
    state.updatedAt = listingsPayload.updatedAt || '';

    if (insightsRes.ok) {
      state.insights = await insightsRes.json();
    }

    renderSiteConfig();
    renderStats();
    populateFilterOptions();
    renderCategoryTabs();
    renderListings();
    renderMarketInsights();
    renderPriceGuide();
  } catch (err) {
    console.error(err);
    dom.listingsGrid.innerHTML = `
      <div class="empty-state">
        <h3>تعذر تحميل العروض حالياً</h3>
        <p>يرجى إعادة تحميل الصفحة أو التواصل معنا مباشرة عبر واتساب على الرقم 98088899.</p>
      </div>
    `;
  }
}

init();
