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
  query: '',
  mode: 'upcoming', // upcoming | all | month | bookmarks | vrat | ekadashi | purnima | amavasya
  monthIndex: 'all'
};

function downloadBulkICS(rows, label = 'festivals') {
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
    'X-WR-CALNAME:भारतीय पंचांग पर्व'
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
      `UID:bp-bulk-${row.isoDate}-${row.id}@panchang`,
      `DTSTART;VALUE=DATE:${fmt(dt)}`,
      `DTEND;VALUE=DATE:${fmt(next)}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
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
  showToast(`${rows.length} पर्व .ICS कैलेंडर फाइल में एक्सपोर्ट हुए!`);
}

export function renderFestivals(container, { openDayModal, openFestivalModal }) {
  const d = store.useDevanagariDigits;

  const monthOptions = store.months
    .map(
      (m, i) =>
        `<option value="${i}" ${String(filterState.monthIndex) === String(i) ? 'selected' : ''}>${escapeHtml(m.nameHi)} ${escapeHtml(formatDigits(m.year, d))}</option>`
    )
    .join('');

  const chips = [
    { id: 'upcoming', label: 'आगामी पर्व' },
    { id: 'all', label: 'सभी पर्व' },
    { id: 'month', label: 'वर्तमान माह' },
    { id: 'bookmarks', label: 'बुकमार्क' },
    { id: 'vrat', label: 'व्रत पूर्ण ✓' },
    { id: 'ekadashi', label: 'एकादशी' },
    { id: 'purnima', label: 'पूर्णिमा' },
    { id: 'amavasya', label: 'अमावस्या' }
  ];

  container.innerHTML = `
    <div class="stack-md">
      <section class="card stack-sm">
        <div class="grid-2">
          <div class="search-bar">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="festivalSearchInput"
              class="text-input"
              placeholder="खोजें (हिन्दी या Hinglish: Diwali, Ekadashi, Sawan)..."
              value="${escapeHtml(filterState.query)}"
              autocomplete="off"
            >
          </div>
          <select id="festivalMonthFilter" class="select-input" aria-label="माह के अनुसार फ़िल्टर">
            <option value="all" ${filterState.monthIndex === 'all' ? 'selected' : ''}>सभी माह</option>
            ${monthOptions}
          </select>
        </div>

        <div class="chip-row" id="festivalChips">
          ${chips
            .map(
              (c) =>
                `<button type="button" class="chip ${filterState.mode === c.id ? 'active' : ''}" data-mode="${c.id}">${c.label}</button>`
            )
            .join('')}
        </div>
      </section>

      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="sparkles"></i> परिणाम</h2>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="badge badge-festival" id="festivalCountBadge">0</span>
            <button type="button" class="btn btn-sm btn-soft no-print" id="bulkExportIcsBtn" title="इन सभी पर्वों को कैलेंडर फाइल में सेव करें">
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
  const searchInput = container.querySelector('#festivalSearchInput');
  const monthSelect = container.querySelector('#festivalMonthFilter');
  let lastFilteredItems = [];

  function updateResults() {
    const q = filterState.query.trim();
    const todayRow = store.getTodayRow();
    const currentMonthIdx = todayRow ? todayRow.monthIndex : 0;

    let items;
    if (filterState.mode === 'bookmarks') {
      items = store.rows.filter((r) => store.isBookmarked(r.isoDate));
    } else if (filterState.mode === 'vrat') {
      items = store.rows.filter((r) => personal.isVratDone(r.isoDate));
    } else {
      items = [...store.festivals];
    }

    if (filterState.mode === 'upcoming') {
      items = items.filter((r) => r.isoDate && r.isoDate >= store.todayISO);
    } else if (filterState.mode === 'month') {
      items = items.filter((r) => r.monthIndex === currentMonthIdx);
    } else if (filterState.mode === 'ekadashi') {
      items = items.filter((r) => /एकादशी|ekadashi/i.test(r.combinedNotes) || r.tithi === '11');
    } else if (filterState.mode === 'purnima') {
      items = items.filter((r) => /पूर्णिमा|purnima/i.test(r.combinedNotes) || r.tithi === '15');
    } else if (filterState.mode === 'amavasya') {
      items = items.filter((r) => /अमावस्या|amavasya/i.test(r.combinedNotes) || r.tithi === '30');
    }

    if (filterState.monthIndex !== 'all') {
      const mIdx = Number(filterState.monthIndex);
      items = items.filter((r) => r.monthIndex === mIdx);
    }

    if (q) {
      items = items.filter((r) => matchesFuzzyQuery(r, q));
    }

    lastFilteredItems = items;
    countEl.textContent = formatDigits(items.length, d);

    if (items.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i data-lucide="search-x"></i>
          <p>इस फ़िल्टर के लिए कोई पर्व नहीं मिला।</p>
        </div>
      `;
      refreshIcons(listEl);
      return;
    }

    listEl.innerHTML = items
      .map((r) => {
        const dt = parseLocalISO(r.isoDate);
        const dayNum = dt ? formatDigits(dt.getDate(), d) : '';
        const monShort = dt ? dt.toLocaleString('en-IN', { month: 'short' }) : '';
        const wk = getWeekdayMeta(r.weekday);
        const diff = daysBetweenISO(store.todayISO, r.isoDate);
        const vratMarked = personal.isVratDone(r.isoDate);

        let badge = '';
        if (r.isPast) badge = '<span class="badge badge-past">बीत चुका ✓</span>';
        else if (diff === 0) badge = '<span class="badge badge-accent">आज</span>';
        else if (diff === 1) badge = '<span class="badge badge-festival">कल</span>';
        else if (diff > 1 && diff <= 45) badge = `<span class="badge">${formatDigits(diff, d)} दिन</span>`;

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

  searchInput.addEventListener('input', (e) => {
    filterState.query = e.target.value;
    updateResults();
  });

  monthSelect.addEventListener('change', (e) => {
    filterState.monthIndex = e.target.value;
    updateResults();
  });

  container.querySelector('#bulkExportIcsBtn')?.addEventListener('click', () => {
    downloadBulkICS(lastFilteredItems, filterState.mode);
  });

  container.querySelectorAll('#festivalChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      filterState.mode = chip.dataset.mode;
      container.querySelectorAll('#festivalChips .chip').forEach((c) => c.classList.toggle('active', c === chip));
      updateResults();
    });
  });

  updateResults();
}