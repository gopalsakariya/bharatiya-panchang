import { WEEKDAYS } from '../config.js';
import { store } from '../store.js';
import { personal, FAMILY_EVENT_TYPES } from '../personal.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianShort,
  daysBetweenISO,
  getDayOffset,
  getWeekdayMeta,
  refreshIcons
} from '../utils.js';
import { buildHeroBannerHtml, bindHeroBannerEvents } from './today.js';

let keyAbortController = null;
let selectedRowId = null;

export function renderCalendar(container, { openDayModal, openFestivalModal, navigate }) {
  const d = store.useDevanagariDigits;
  const monthObj = store.getMonth(store.selectedMonthIndex);
  const todayRow = store.getTodayRow();
  if (!monthObj) return;

  const canPrev = store.selectedMonthIndex > 0;
  const canNext = store.selectedMonthIndex < store.months.length - 1;

  // 1. Year Dropdown (unique Vikram Years)
  const uniqueYears = [...new Set(store.months.map((m) => m.year).filter(Boolean))];
  const yearOptionsHtml = uniqueYears
    .map(
      (yr) =>
        `<option value="${escapeHtml(yr)}" ${yr === monthObj.year ? 'selected' : ''}>${escapeHtml(formatDigits(yr, d))}</option>`
    )
    .join('');

  // 2. Month Dropdown (months within selected Vikram Year)
  const monthsInYear = store.months.filter((m) => m.year === monthObj.year);
  const monthOptionsHtml = monthsInYear
    .map((m) => {
      const numPart = m.monthIndexNum ? `(${formatDigits(m.monthIndexNum, d)}) ` : '';
      const selected = m.index === store.selectedMonthIndex ? 'selected' : '';
      return `<option value="${m.index}" ${selected}>${escapeHtml(numPart)}${escapeHtml(m.nameHi)}</option>`;
    })
    .join('');

  // 3. Tithi Dropdown (days within selected Month)
  const tithiOptionsHtml = [
    '<option value="">तिथि चुनें...</option>',
    ...monthObj.rows.map((row) => {
      const gregShort = formatGregorianShort(row.isoDate, d);
      const fam = personal.getFamilyEventsForRow(row).length > 0;
      const mark = row.hasFestival ? ' ★' : fam ? ' ♥' : '';
      const isSelected = selectedRowId === row.id ? 'selected' : '';
      return `<option value="${row.id}" ${isSelected}>तिथि ${escapeHtml(formatDigits(row.tithi, d))} (${escapeHtml(gregShort)})${mark}</option>`;
    })
  ].join('');

  const weekdaysHtml = WEEKDAYS.map(
    (w, i) => `<div class="weekday-head ${i === 0 ? 'is-sun' : ''}">${escapeHtml(w.short)}</div>`
  ).join('');

  // Leading offset ghost cells
  const firstRow = monthObj.rows[0];
  const dayOffset = firstRow ? getDayOffset(firstRow.weekday) : 0;
  const cells = [];

  for (let i = 0; i < dayOffset; i++) {
    cells.push(`
      <button type="button" class="day-cell is-ghost" data-step="-1" ${!canPrev ? 'disabled' : ''} aria-label="पिछला माह">
        <i data-lucide="chevron-left"></i>
      </button>
    `);
  }

  let monthFamilyMatches = [];

  // Month day cells
  monthObj.rows.forEach((row) => {
    const classes = ['day-cell'];
    if (row.isToday) classes.push('is-today');
    else if (row.isPast) classes.push('is-past');
    if (row.hasFestival) classes.push('has-festival');
    if (row.isSplitTithi) classes.push('is-split');
    if (selectedRowId === row.id) classes.push('is-selected');

    const tithiDisplay = formatDigits(row.tithi, d);
    const gregShort = formatGregorianShort(row.isoDate, d);
    const compactClass = row.tithi.length > 2 ? 'is-compact' : '';
    const isSaved = store.isBookmarked(row.isoDate);
    const hasPersonalNote = personal.hasNote(row.isoDate);
    const familyEvents = personal.getFamilyEventsForRow(row);

    if (familyEvents.length > 0) {
      familyEvents.forEach((ev) => monthFamilyMatches.push({ row, ev }));
    }

    const pastMarkHtml =
      row.isPast && !row.isToday
        ? `<span class="day-past-mark" title="बीत चुका दिन" aria-hidden="true">✕</span>`
        : '';

    const hasDots = row.hasFestival || isSaved || familyEvents.length > 0 || hasPersonalNote;
    const dots = hasDots
      ? `<div class="day-dots">
           ${row.hasFestival ? '<span class="dot-festival" title="पर्व/विशेष"></span>' : ''}
           ${familyEvents.length > 0 ? '<span class="dot-family" title="परिवार तिथि"></span>' : ''}
           ${hasPersonalNote ? '<span class="dot-note" title="निजी नोट"></span>' : ''}
           ${isSaved ? '<span class="dot-bookmark" title="बुकमार्क"></span>' : ''}
         </div>`
      : '';

    cells.push(`
      <button
        type="button"
        class="${classes.join(' ')}"
        data-day-row-id="${row.id}"
        aria-label="${escapeHtml(`${row.monthHi} तिथि ${row.tithi}, ${gregShort}${row.isPast ? ' (बीत चुका)' : ''}${row.hasFestival ? ', ' + row.combinedNotes : ''}`)}"
      >
        ${pastMarkHtml}
        ${dots}
        <span class="day-tithi ${compactClass}">${escapeHtml(tithiDisplay)}</span>
        <span class="day-greg">${escapeHtml(gregShort)}</span>
      </button>
    `);
  });

  // Trailing ghost cells
  const remainder = (dayOffset + monthObj.rows.length) % 7;
  if (remainder !== 0) {
    for (let i = 0; i < 7 - remainder; i++) {
      cells.push(`
        <button type="button" class="day-cell is-ghost" data-step="1" ${!canNext ? 'disabled' : ''} aria-label="अगला माह">
          <i data-lucide="chevron-right"></i>
        </button>
      `);
    }
  }

  // Below-grid festivals list: clicking opens Dedicated Festival Information Popup
  const monthFestivals = monthObj.rows.filter((r) => r.hasFestival);
  const festivalsHtml = monthFestivals.length
    ? monthFestivals
        .map((r) => {
          const wk = getWeekdayMeta(r.weekday);
          const diff = daysBetweenISO(store.todayISO, r.isoDate);
          let statusBadge = '';
          if (r.isPast) statusBadge = '<span class="badge badge-past">बीत चुका ✓</span>';
          else if (diff === 0) statusBadge = '<span class="badge badge-accent">आज</span>';
          else if (diff === 1) statusBadge = '<span class="badge badge-festival">कल</span>';
          else if (diff > 1) statusBadge = `<span class="badge">${formatDigits(diff, d)} दिन</span>`;

          return `
            <button type="button" class="festival-item ${r.isPast ? 'is-past' : ''}" data-fest-row-id="${r.id}">
              <div class="festival-date-box">
                <div class="festival-date-day">${escapeHtml(formatDigits(r.tithi, d))}</div>
                <div class="festival-date-mon">तिथि</div>
              </div>
              <div class="festival-info">
                <div class="festival-title">${escapeHtml(r.combinedNotes)}</div>
                <div class="festival-meta">${escapeHtml(formatGregorianShort(r.isoDate, d))}${wk ? ` • ${escapeHtml(wk.full)}` : ''}</div>
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                ${statusBadge}
                <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
              </div>
            </button>
          `;
        })
        .join('')
    : `<div class="empty-state"><p>इस माह में कोई विशेष पर्व दर्ज नहीं है।</p></div>`;

  const monthFamilySection = monthFamilyMatches.length
    ? `
      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="heart"></i> इस माह की परिवार तिथियाँ</h2>
          <span class="badge badge-family">${formatDigits(monthFamilyMatches.length, d)}</span>
        </div>
        <div class="festival-list">
          ${monthFamilyMatches
            .map(({ row, ev }) => {
              const meta = FAMILY_EVENT_TYPES[ev.type] || FAMILY_EVENT_TYPES.other;
              return `
                <button type="button" class="festival-item ${row.isPast ? 'is-past' : ''}" style="border-left-color:var(--secondary);" data-day-row-id="${row.id}">
                  <div class="festival-date-box">
                    <div class="festival-date-day" style="color:var(--secondary);">${escapeHtml(formatDigits(row.tithi, d))}</div>
                    <div class="festival-date-mon">तिथि</div>
                  </div>
                  <div class="festival-info">
                    <div class="festival-title">${escapeHtml(ev.title)}</div>
                    <div class="festival-meta">${escapeHtml(meta.label)} • ${escapeHtml(formatGregorianShort(row.isoDate, d))}</div>
                  </div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    ${row.isPast ? '<span class="badge badge-past">बीत चुका ✓</span>' : ''}
                    <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </section>
    `
    : '';

  const heroBannerSection = todayRow
    ? buildHeroBannerHtml(todayRow, { mode: 'calendar', useDev: d })
    : '';

  container.innerHTML = `
    <div class="stack-md">
      <!-- Today's Panchang Banner + Next Festival/Note Countdown -->
      ${heroBannerSection}

      <section class="card">
        <!-- Toolbar with 3 Separate Dropdowns (Year, Month, Tithi) -->
        <div class="calendar-toolbar no-print">
          <div class="triple-dropdown-bar">
            <button type="button" class="icon-btn" id="prevMonthBtn" ${!canPrev ? 'disabled' : ''} aria-label="पिछला माह">
              <i data-lucide="chevron-left"></i>
            </button>

            <div class="dropdown-field">
              <label class="dropdown-label" for="calYearSelect">वर्ष (संवत)</label>
              <select id="calYearSelect" class="select-input">${yearOptionsHtml}</select>
            </div>

            <div class="dropdown-field">
              <label class="dropdown-label" for="calMonthSelect">माह</label>
              <select id="calMonthSelect" class="select-input">${monthOptionsHtml}</select>
            </div>

            <div class="dropdown-field">
              <label class="dropdown-label" for="calTithiSelect">तिथि</label>
              <select id="calTithiSelect" class="select-input">${tithiOptionsHtml}</select>
            </div>

            <button type="button" class="icon-btn" id="nextMonthBtn" ${!canNext ? 'disabled' : ''} aria-label="अगला माह">
              <i data-lucide="chevron-right"></i>
            </button>
          </div>

          <div class="toolbar-quick-btns">
            <button type="button" class="btn btn-soft btn-sm" id="calTodayBtn">
              <i data-lucide="calendar-check-2"></i> आज
            </button>
            <button type="button" class="btn btn-sm" id="calPrintBtn" title="प्रिंट करें">
              <i data-lucide="printer"></i> प्रिंट
            </button>
          </div>
        </div>

        <!-- Metadata Strip -->
        <div class="calendar-meta-strip">
          <span class="badge badge-accent"><i data-lucide="clock"></i> विक्रम संवत ${escapeHtml(formatDigits(monthObj.year, d))}</span>
          <span class="badge"><i data-lucide="hourglass"></i> कलियुग ${escapeHtml(formatDigits(monthObj.kaliYuga, d))}</span>
          <span class="badge"><i data-lucide="cloud-sun"></i> ऋतु: ${escapeHtml(monthObj.ritu || '—')}</span>
          <span class="badge badge-festival"><i data-lucide="sparkles"></i> ${formatDigits(monthObj.festivalCount, d)} पर्व</span>
          ${
            monthFamilyMatches.length
              ? `<span class="badge badge-family"><i data-lucide="heart"></i> ${formatDigits(monthFamilyMatches.length, d)} परिवार तिथि</span>`
              : ''
          }
        </div>

        <!-- 7-Column Calendar Matrix -->
        <div class="weekdays-row">${weekdaysHtml}</div>
        <div class="days-matrix" id="daysMatrix">${cells.join('')}</div>

        <!-- Legend -->
        <div style="display:flex; flex-wrap:wrap; gap:14px; margin-top:14px; font-size:0.78rem; color:var(--text-secondary);">
          <span style="display:inline-flex; align-items:center; gap:6px;"><span style="width:10px; height:10px; border-radius:3px; border:2px solid var(--accent); display:inline-block;"></span> आज</span>
          <span style="display:inline-flex; align-items:center; gap:6px;"><strong style="color:var(--text-muted); font-size:0.75rem;">✕</strong> बीत चुका दिन</span>
          <span style="display:inline-flex; align-items:center; gap:6px;"><span class="dot-festival" style="display:inline-block;"></span> पर्व / विशेष</span>
          <span style="display:inline-flex; align-items:center; gap:6px;"><span class="dot-family" style="display:inline-block;"></span> परिवार तिथि</span>
          <span style="display:inline-flex; align-items:center; gap:6px;"><span class="dot-note" style="display:inline-block;"></span> निजी नोट</span>
          <span style="display:inline-flex; align-items:center; gap:6px;"><span class="dot-bookmark" style="display:inline-block;"></span> बुकमार्क</span>
        </div>
      </section>

      ${monthFamilySection}

      <!-- Month Festivals (Clicking opens Dedicated Festival Info Popup with all years/tithis) -->
      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="scroll-text"></i> ${escapeHtml(monthObj.nameHi)} माह के पर्व एवं व्रत</h2>
          <span class="badge badge-festival">${formatDigits(monthFestivals.length, d)}</span>
        </div>
        <div class="festival-list">${festivalsHtml}</div>
      </section>
    </div>
  `;

  if (todayRow) {
    bindHeroBannerEvents(container, todayRow, { openDayModal, openFestivalModal, navigate });
  }

  const rerender = () => {
    renderCalendar(container, { openDayModal, openFestivalModal, navigate });
    refreshIcons(container);
  };

  const stepMonth = (delta) => {
    const next = store.selectedMonthIndex + delta;
    if (next >= 0 && next < store.months.length) {
      selectedRowId = null;
      store.setSelectedMonth(next);
      rerender();
    }
  };

  container.querySelector('#prevMonthBtn')?.addEventListener('click', () => stepMonth(-1));
  container.querySelector('#nextMonthBtn')?.addEventListener('click', () => stepMonth(1));

  // Year Dropdown
  container.querySelector('#calYearSelect')?.addEventListener('change', (e) => {
    const targetYear = e.target.value;
    const yearMonths = store.months.filter((m) => m.year === targetYear);
    if (yearMonths.length > 0) {
      const sameMonth = yearMonths.find((m) => m.name === monthObj.name) || yearMonths[0];
      selectedRowId = null;
      store.setSelectedMonth(sameMonth.index);
      rerender();
    }
  });

  // Month Dropdown
  container.querySelector('#calMonthSelect')?.addEventListener('change', (e) => {
    selectedRowId = null;
    store.setSelectedMonth(Number(e.target.value));
    rerender();
  });

  // Tithi Dropdown -> highlight & open Day popup (with top "पूर्ण तिथि देखें" button)
  container.querySelector('#calTithiSelect')?.addEventListener('change', (e) => {
    if (!e.target.value) return;
    const row = store.rows[Number(e.target.value)];
    if (row) {
      selectedRowId = row.id;
      rerender();
      openDayModal(row);
    }
  });

  container.querySelector('#calTodayBtn')?.addEventListener('click', () => {
    selectedRowId = null;
    store.jumpToDate(store.todayISO, false);
    rerender();
  });

  container.querySelector('#calPrintBtn')?.addEventListener('click', () => window.print());

  // Click any day cell in grid -> open Day popup
  container.querySelectorAll('[data-day-row-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const row = store.rows[Number(el.dataset.dayRowId)];
      if (row) {
        selectedRowId = row.id;
        openDayModal(row);
      }
    });
  });

  // Click any festival in below list -> open Dedicated Festival Info popup
  container.querySelectorAll('[data-fest-row-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const row = store.rows[Number(el.dataset.festRowId)];
      if (row && openFestivalModal) {
        openFestivalModal(row);
      } else if (row) {
        openDayModal(row);
      }
    });
  });

  // Ghost cells navigate adjacent month
  container.querySelectorAll('.day-cell.is-ghost[data-step]').forEach((el) => {
    el.addEventListener('click', () => stepMonth(Number(el.dataset.step)));
  });

  // Mobile horizontal swipe
  const matrix = container.querySelector('#daysMatrix');
  if (matrix) {
    let startX = 0;
    let startY = 0;
    matrix.addEventListener(
      'touchstart',
      (e) => {
        startX = e.changedTouches[0].clientX;
        startY = e.changedTouches[0].clientY;
      },
      { passive: true }
    );
    matrix.addEventListener(
      'touchend',
      (e) => {
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          stepMonth(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );
  }

  // Keyboard arrow navigation
  if (keyAbortController) keyAbortController.abort();
  keyAbortController = new AbortController();
  window.addEventListener(
    'keydown',
    (e) => {
      if (!document.getElementById('daysMatrix')) {
        keyAbortController.abort();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') stepMonth(-1);
      if (e.key === 'ArrowRight') stepMonth(1);
    },
    { signal: keyAbortController.signal }
  );
}