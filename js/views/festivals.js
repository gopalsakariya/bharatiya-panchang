import { store } from '../store.js';
import { personal } from '../personal.js';
import { matchesFuzzyQuery } from '../voice.js';
import {
  escapeHtml,
  formatDigits,
  daysBetweenISO,
  parseLocalISO,
  getWeekdayMeta,
  showToast,
  refreshIcons
} from '../utils.js';

let filterState = {
  initialized: false,
  query: '',
  mode: 'all', // all | upcoming | nationalGovt | bank | global | bookmarks | vrat | ekadashi | purnima | amavasya
  yearFrom: 'all',
  yearTo: 'all',
  monthHi: 'all'
};

function syncDefaultCurrentMonth() {
  if (filterState.initialized) return;
  const todayRow = store.getTodayRow();
  if (!todayRow) return;

  filterState.yearFrom = todayRow.vikramYear || 'all';
  filterState.yearTo = todayRow.vikramYear || 'all';
  filterState.monthHi = todayRow.monthHi || 'all';
  filterState.mode = 'all';
  filterState.initialized = true;
}

function applyCurrentMonthPreset() {
  const todayRow = store.getTodayRow();
  filterState.yearFrom = todayRow?.vikramYear || 'all';
  filterState.yearTo = todayRow?.vikramYear || 'all';
  filterState.monthHi = todayRow?.monthHi || 'all';
  filterState.mode = 'all';
  filterState.initialized = true;
}

function downloadBulkICSWithAlarms(rows, label = 'festivals') {
  if (!rows || rows.length === 0) {
    showToast('एक्सपोर्ट करने के लिए कोई पर्व उपलब्ध नहीं है');
    return;
  }

  const fmt = (d) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bharatiya Panchang Pro//HI',
    'X-WR-CALNAME:भारतीय पंचांग पर्व एवं अवकाश अलार्म'
  ];

  rows.forEach((row) => {
    const dt = parseLocalISO(row.isoDate);
    if (!dt) return;
    const next = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1);
    const summary = (row.combinedNotes || `${row.monthHi} तिथि ${row.tithi}`)
      .replace(/[\r\n]+/g, ' ')
      .replace(/([,;\\])/g, '\\$1');
    const desc = `माह: ${row.monthHi} | तिथि: ${row.tithi} | विक्रम संवत: ${row.vikramYear}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:bp-alarm-${row.isoDate}-${row.id}@panchang`,
      `DTSTART;VALUE=DATE:${fmt(dt)}`,
      `DTEND;VALUE=DATE:${fmt(next)}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT17H',
      'ACTION:DISPLAY',
      `DESCRIPTION:कल ${summary} (${row.monthHi} तिथि ${row.tithi})`,
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bharatiya-panchang-${label}-${store.todayISO}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`${rows.length} पर्व/अवकाश (१ दिन पूर्व अलार्म सहित) .ICS में सेव हुए!`);
}

export function renderFestivals(container, { openDayModal, openFestivalModal }) {
  syncDefaultCurrentMonth();

  const d = store.useDevanagariDigits;
  const todayRow = store.getTodayRow();
  const currentSamvat = todayRow?.vikramYear || '';
  const currentMonthHi = todayRow?.monthHi || '';
  const activePackSamvat =
    filterState.yearFrom !== 'all' ? filterState.yearFrom : currentSamvat;

  const uniqueYears = [...new Set(store.months.map((m) => m.year).filter(Boolean))];

  const buildYearOptions = (selectedVal) =>
    [
      `<option value="all" ${selectedVal === 'all' ? 'selected' : ''}>सभी संवत वर्ष</option>`,
      ...uniqueYears.map(
        (yr) =>
          `<option value="${escapeHtml(yr)}" ${String(selectedVal) === String(yr) ? 'selected' : ''}>संवत ${escapeHtml(formatDigits(yr, d))}</option>`
      )
    ].join('');

  const isSingleYear =
    filterState.yearFrom !== 'all' &&
    filterState.yearTo !== 'all' &&
    String(filterState.yearFrom) === String(filterState.yearTo);

  let monthList = [];
  if (isSingleYear) {
    const yearMonths = store.months.filter((m) => String(m.year) === String(filterState.yearFrom));
    monthList = yearMonths.map((m) => ({
      value: m.nameHi,
      label: `${m.monthIndexNum ? `(${formatDigits(m.monthIndexNum, d)}) ` : ''}${m.nameHi}`
    }));
  } else {
    const seen = new Set();
    store.months.forEach((m) => {
      if (m.nameHi && !seen.has(m.nameHi)) {
        seen.add(m.nameHi);
        monthList.push({ value: m.nameHi, label: m.nameHi });
      }
    });
  }

  if (filterState.monthHi !== 'all' && !monthList.some((m) => m.value === filterState.monthHi)) {
    filterState.monthHi = 'all';
  }

  const monthOptions = [
    `<option value="all" ${filterState.monthHi === 'all' ? 'selected' : ''}>सभी माह (पूरा वर्ष)</option>`,
    ...monthList.map(
      (m) =>
        `<option value="${escapeHtml(m.value)}" ${filterState.monthHi === m.value ? 'selected' : ''}>${escapeHtml(m.label)}</option>`
    )
  ].join('');

  const isCurrentMonthActive =
    filterState.yearFrom === currentSamvat &&
    filterState.yearTo === currentSamvat &&
    filterState.monthHi === currentMonthHi &&
    filterState.mode === 'all';

  const isCurrentYearActive =
    filterState.yearFrom === currentSamvat &&
    filterState.yearTo === currentSamvat &&
    filterState.monthHi === 'all' &&
    filterState.mode === 'all';

  const isAllYearsUpcomingActive =
    filterState.yearFrom === 'all' &&
    filterState.yearTo === 'all' &&
    filterState.monthHi === 'all' &&
    filterState.mode === 'upcoming';

  const isAllYearsAllActive =
    filterState.yearFrom === 'all' &&
    filterState.yearTo === 'all' &&
    filterState.monthHi === 'all' &&
    filterState.mode === 'all';

  const chips = [
    { id: 'preset-current-month', label: 'वर्तमान माह', active: isCurrentMonthActive },
    { id: 'preset-current-year', label: 'वर्तमान संवत', active: isCurrentYearActive },
    { id: 'nationalGovt', label: 'राष्ट्रीय / सरकारी', active: filterState.mode === 'nationalGovt' },
    { id: 'bank', label: 'बैंक अवकाश', active: filterState.mode === 'bank' },
    { id: 'global', label: 'वैश्विक दिवस', active: filterState.mode === 'global' },
    { id: 'ekadashi', label: 'एकादशी', active: filterState.mode === 'ekadashi' },
    { id: 'purnima', label: 'पूर्णिमा', active: filterState.mode === 'purnima' },
    { id: 'amavasya', label: 'अमावस्या', active: filterState.mode === 'amavasya' },
    { id: 'preset-upcoming-all', label: 'आगामी (सभी वर्ष)', active: isAllYearsUpcomingActive },
    { id: 'preset-all-years', label: 'सभी वर्ष', active: isAllYearsAllActive },
    { id: 'bookmarks', label: 'बुकमार्क', active: filterState.mode === 'bookmarks' },
    { id: 'vrat', label: 'व्रत पूर्ण ✓', active: filterState.mode === 'vrat' }
  ];

  container.innerHTML = `
    <div class="stack-md">
      <section class="card stack-sm">
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <div class="search-bar" style="flex:1; min-width:210px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="festivalSearchInput"
              class="text-input"
              placeholder="खोजें (पर्व, बैंक अवकाश, Republic Day, Ekadashi, Yoga Day)..."
              value="${escapeHtml(filterState.query)}"
              autocomplete="off"
            >
          </div>
          <button type="button" class="btn btn-sm btn-soft" id="festivalResetCurrentBtn" title="वर्तमान माह व संवत पर लौटें">
            <i data-lucide="rotate-ccw"></i> वर्तमान माह
          </button>
        </div>

        <div class="grid-3" style="gap:8px; align-items:end;">
          <div class="dropdown-field">
            <label class="dropdown-label" for="festivalYearFromFilter">प्रारंभ संवत (वर्ष से)</label>
            <select id="festivalYearFromFilter" class="select-input" aria-label="प्रारंभ विक्रम संवत वर्ष">
              ${buildYearOptions(filterState.yearFrom)}
            </select>
          </div>

          <div class="dropdown-field">
            <label class="dropdown-label" for="festivalYearToFilter">अंतिम संवत (वर्ष तक)</label>
            <select id="festivalYearToFilter" class="select-input" aria-label="अंतिम विक्रम संवत वर्ष">
              ${buildYearOptions(filterState.yearTo)}
            </select>
          </div>

          <div class="dropdown-field">
            <label class="dropdown-label" for="festivalMonthFilter">हिन्दू माह</label>
            <select id="festivalMonthFilter" class="select-input" aria-label="हिन्दू माह चुनें">
              ${monthOptions}
            </select>
          </div>
        </div>

        <div class="chip-row" id="festivalChips">
          ${chips
            .map(
              (c) =>
                `<button type="button" class="chip ${c.active ? 'active' : ''}" data-mode="${c.id}">${c.label}</button>`
            )
            .join('')}
        </div>

        <!-- One-Click Samvat .ICS Alarm Packs (With 1-Day Prior VALARM) -->
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding-top:8px; border-top:1px solid var(--border-subtle);">
          <span style="font-size:0.78rem; font-weight:700; color:var(--text-secondary);">
            संवत ${escapeHtml(formatDigits(activePackSamvat, d))} कैलेंडर अलार्म पैक:
          </span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" data-alarm-pack="ekadashi" style="padding:5px 10px; font-size:0.76rem;">
              🔔 सभी एकादशी .ICS
            </button>
            <button type="button" class="btn btn-sm" data-alarm-pack="purnima" style="padding:5px 10px; font-size:0.76rem;">
              🌕 सभी पूर्णिमा .ICS
            </button>
            <button type="button" class="btn btn-sm" data-alarm-pack="amavasya" style="padding:5px 10px; font-size:0.76rem;">
              🌑 सभी अमावस्या .ICS
            </button>
            <button type="button" class="btn btn-sm" data-alarm-pack="nationalGovt" style="padding:5px 10px; font-size:0.76rem;">
              🇮🇳 राष्ट्रीय अवकाश .ICS
            </button>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="section-header">
          <div>
            <h2 class="section-title"><i data-lucide="sparkles"></i> परिणाम</h2>
            <p style="font-size:0.78rem; color:var(--text-secondary); margin-top:2px;" id="festivalScopeSummary"></p>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="badge badge-festival" id="festivalCountBadge">0</span>
            <button type="button" class="btn btn-sm btn-soft no-print" id="bulkExportIcsBtn" title="इन सभी पर्वों/अवकाशों को अलार्म सहित कैलेंडर फाइल में सेव करें">
              <i data-lucide="calendar-arrow-down"></i> सभी .ICS सेव
            </button>
          </div>
        </div>
        <div class="festival-list" id="festivalResultsList"></div>
      </section>
    </div>
  `;

  const listEl = container.querySelector('#festivalResultsList');
  const countEl = container.querySelector('#festivalCountBadge');
  const summaryEl = container.querySelector('#festivalScopeSummary');
  const searchInput = container.querySelector('#festivalSearchInput');
  const yearFromSelect = container.querySelector('#festivalYearFromFilter');
  const yearToSelect = container.querySelector('#festivalYearToFilter');
  const monthSelect = container.querySelector('#festivalMonthFilter');
  let lastFilteredItems = [];

  function getScopeSummaryText() {
    const yrPart =
      filterState.yearFrom === 'all' && filterState.yearTo === 'all'
        ? 'सभी विक्रम संवत वर्ष'
        : filterState.yearFrom === filterState.yearTo
        ? `विक्रम संवत ${formatDigits(filterState.yearFrom, d)}`
        : `विक्रम संवत ${formatDigits(filterState.yearFrom === 'all' ? uniqueYears[0] || '' : filterState.yearFrom, d)} – ${formatDigits(filterState.yearTo === 'all' ? uniqueYears[uniqueYears.length - 1] || '' : filterState.yearTo, d)}`;

    const monPart = filterState.monthHi === 'all' ? 'सभी माह' : `${filterState.monthHi} माह`;
    return `${yrPart} • ${monPart}`;
  }

  function updateResults() {
    const q = filterState.query.trim();

    let items;
    if (filterState.mode === 'bookmarks') {
      items = store.rows.filter((r) => store.isBookmarked(r.isoDate));
    } else if (filterState.mode === 'vrat') {
      items = store.rows.filter((r) => personal.isVratDone(r.isoDate));
    } else {
      items = [...store.festivals];
    }

    const yFromNum = filterState.yearFrom !== 'all' ? Number(filterState.yearFrom) : null;
    const yToNum = filterState.yearTo !== 'all' ? Number(filterState.yearTo) : null;

    if (yFromNum !== null || yToNum !== null) {
      items = items.filter((r) => {
        const y = Number(r.vikramYear);
        if (Number.isNaN(y)) return false;
        if (yFromNum !== null && y < yFromNum) return false;
        if (yToNum !== null && y > yToNum) return false;
        return true;
      });
    }

    if (filterState.monthHi !== 'all') {
      items = items.filter((r) => r.monthHi === filterState.monthHi);
    }

    if (filterState.mode === 'upcoming') {
      items = items.filter((r) => r.isoDate && r.isoDate >= store.todayISO);
    } else if (filterState.mode === 'nationalGovt') {
      items = items.filter((r) => Array.isArray(r.holidayCategories) && r.holidayCategories.includes('nationalGovt'));
    } else if (filterState.mode === 'bank') {
      items = items.filter((r) => Array.isArray(r.holidayCategories) && r.holidayCategories.includes('bank'));
    } else if (filterState.mode === 'global') {
      items = items.filter((r) => Array.isArray(r.holidayCategories) && r.holidayCategories.includes('global'));
    } else if (filterState.mode === 'ekadashi') {
      items = items.filter((r) => /एकादशी|ekadashi/i.test(r.combinedNotes) || r.tithi === '11');
    } else if (filterState.mode === 'purnima') {
      items = items.filter((r) => /पूर्णिमा|purnima/i.test(r.combinedNotes) || r.tithi === '15');
    } else if (filterState.mode === 'amavasya') {
      items = items.filter((r) => /अमावस्या|amavasya/i.test(r.combinedNotes) || r.tithi === '30');
    }

    if (q) {
      items = items.filter(
        (r) =>
          matchesFuzzyQuery(r, q) ||
          (Array.isArray(r.holidayBadges) && r.holidayBadges.join(' ').toLowerCase().includes(q.toLowerCase()))
      );
    }

    lastFilteredItems = items;
    countEl.textContent = formatDigits(items.length, d);
    if (summaryEl) summaryEl.textContent = getScopeSummaryText();

    if (items.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i data-lucide="search-x"></i>
          <p>चुने गए संवत वर्ष और माह के लिए कोई पर्व या अवकाश नहीं मिला।</p>
        </div>
      `;
      refreshIcons(listEl);
      return;
    }

    listEl.innerHTML = items
      .map((r) => {
        const dt = parseLocalISO(r.isoDate);
        const dayNum = dt ? formatDigits(dt.getDate(), d) : '';
        const monShort = dt
          ? `${dt.toLocaleString('en-IN', { month: 'short' })} ${formatDigits(dt.getFullYear(), d)}`
          : '';
        const wk = getWeekdayMeta(r.weekday);
        const diff = daysBetweenISO(store.todayISO, r.isoDate);
        const vratMarked = personal.isVratDone(r.isoDate);

        let badge = '';
        if (r.isPast) badge = '<span class="badge badge-past">बीत चुका ✓</span>';
        else if (diff === 0) badge = '<span class="badge badge-accent">आज</span>';
        else if (diff === 1) badge = '<span class="badge badge-festival">कल</span>';
        else if (diff > 1 && diff <= 45) badge = `<span class="badge">${formatDigits(diff, d)} दिन</span>`;

        const holidayPills = Array.isArray(r.holidayBadges)
          ? r.holidayBadges
              .slice(0, 2)
              .map((b) => `<span class="badge badge-accent" style="font-size:0.7rem; padding:2px 8px;">${escapeHtml(b)}</span>`)
              .join('')
          : '';

        return `
          <button type="button" class="festival-item ${r.isPast ? 'is-past' : ''}" data-row-id="${r.id}">
            <div class="festival-date-box">
              <div class="festival-date-day">${escapeHtml(dayNum)}</div>
              <div class="festival-date-mon">${escapeHtml(monShort)}</div>
            </div>
            <div class="festival-info">
              <div class="festival-title">${escapeHtml(r.combinedNotes || `${r.monthHi} — तिथि ${formatDigits(r.tithi, d)}`)}</div>
              <div class="festival-meta">
                ${escapeHtml(r.monthHi)} • तिथि ${escapeHtml(formatDigits(r.tithi, d))}${wk ? ` • ${escapeHtml(wk.full)}` : ''} • संवत ${escapeHtml(formatDigits(r.vikramYear, d))}
              </div>
              ${holidayPills ? `<div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:5px;">${holidayPills}</div>` : ''}
            </div>
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              ${vratMarked ? '<span class="badge badge-good">व्रत ✓</span>' : ''}
              ${badge}
            </div>
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-row-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = store.rows[Number(btn.dataset.rowId)];
        if (!row) return;
        if (row.hasFestival && openFestivalModal) {
          openFestivalModal(row);
        } else {
          openDayModal(row);
        }
      });
    });
  }

  const rerenderView = () => {
    renderFestivals(container, { openDayModal, openFestivalModal });
    refreshIcons(container);
  };

  searchInput.addEventListener('input', (e) => {
    filterState.query = e.target.value;
    updateResults();
  });

  yearFromSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    filterState.yearFrom = val;
    if (val === 'all') {
      filterState.yearTo = 'all';
    } else if (filterState.yearTo === 'all' || Number(filterState.yearTo) < Number(val)) {
      filterState.yearTo = val;
    }
    rerenderView();
  });

  yearToSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    filterState.yearTo = val;
    if (val === 'all') {
      filterState.yearFrom = 'all';
    } else if (filterState.yearFrom === 'all' || Number(filterState.yearFrom) > Number(val)) {
      filterState.yearFrom = val;
    }
    rerenderView();
  });

  monthSelect.addEventListener('change', (e) => {
    filterState.monthHi = e.target.value;
    rerenderView();
  });

  container.querySelector('#festivalResetCurrentBtn')?.addEventListener('click', () => {
    applyCurrentMonthPreset();
    rerenderView();
  });

  container.querySelector('#bulkExportIcsBtn')?.addEventListener('click', () => {
    downloadBulkICSWithAlarms(lastFilteredItems, `${filterState.yearFrom}-${filterState.monthHi}`);
  });

  container.querySelectorAll('[data-alarm-pack]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const packType = btn.dataset.alarmPack;
      const yearRows = store.rows.filter((r) => String(r.vikramYear) === String(activePackSamvat));
      let packRows = [];
      if (packType === 'ekadashi') {
        packRows = yearRows.filter(
          (r) => String(r.tithi || '').split(',').map((t) => t.trim()).includes('11') || /एकादशी|ekadashi/i.test(r.combinedNotes)
        );
      } else if (packType === 'purnima') {
        packRows = yearRows.filter(
          (r) => String(r.tithi || '').split(',').map((t) => t.trim()).includes('15') || /पूर्णिमा|purnima/i.test(r.combinedNotes)
        );
      } else if (packType === 'amavasya') {
        packRows = yearRows.filter(
          (r) => String(r.tithi || '').split(',').map((t) => t.trim()).includes('30') || /अमावस्या|amavasya/i.test(r.combinedNotes)
        );
      } else if (packType === 'nationalGovt') {
        packRows = yearRows.filter(
          (r) => Array.isArray(r.holidayCategories) && r.holidayCategories.includes('nationalGovt')
        );
      }
      downloadBulkICSWithAlarms(packRows, `samvat-${activePackSamvat}-${packType}`);
    });
  });

  container.querySelectorAll('#festivalChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const m = chip.dataset.mode;
      if (m === 'preset-current-month') {
        applyCurrentMonthPreset();
      } else if (m === 'preset-current-year') {
        filterState.yearFrom = currentSamvat || 'all';
        filterState.yearTo = currentSamvat || 'all';
        filterState.monthHi = 'all';
        filterState.mode = 'all';
      } else if (m === 'preset-upcoming-all') {
        filterState.yearFrom = 'all';
        filterState.yearTo = 'all';
        filterState.monthHi = 'all';
        filterState.mode = 'upcoming';
      } else if (m === 'preset-all-years') {
        filterState.yearFrom = 'all';
        filterState.yearTo = 'all';
        filterState.monthHi = 'all';
        filterState.mode = 'all';
      } else {
        filterState.mode = m;
      }
      rerenderView();
    });
  });

  updateResults();
}