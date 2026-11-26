import { MONTH_SHORT_HI } from '../config.js';
import { store } from '../store.js';
import { personal, FAMILY_EVENT_TYPES } from '../personal.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianFullHi,
  formatGregorianShort,
  daysBetweenISO,
  showToast,
  refreshIcons
} from '../utils.js';

const PRESET_MANTRAS = [
  'ॐ नमः शिवाय',
  'ॐ नमो भगवते वासुदेवाय',
  'श्री राम जय राम जय जय राम',
  'ॐ गं गणपतये नमः',
  'हरे कृष्ण हरे राम',
  'ॐ भूर्भुवः स्वः (गायत्री मंत्र)'
];

function findNextOccurrenceForFamilyEvent(ev) {
  const matches = store.rows.filter((r) =>
    personal.getFamilyEventsForRow(r).some((m) => m.id === ev.id)
  );
  if (matches.length === 0) return null;
  return matches.find((r) => r.isoDate >= store.todayISO) || matches[matches.length - 1];
}

export function renderTools(container, { openDayModal, navigate }) {
  const d = store.useDevanagariDigits;
  const years = [...new Set(store.months.map((m) => m.year).filter(Boolean))];
  const activeMonth = store.getMonth(store.selectedMonthIndex);
  let selectedYear = activeMonth ? activeMonth.year : years[0] || '';

  const minDate = store.rows[0]?.isoDate || '';
  const maxDate = store.rows[store.rows.length - 1]?.isoDate || '';

  const monthSelectHtml = store.months
    .map(
      (m, i) =>
        `<option value="${i}">${escapeHtml(m.nameHi)} (${escapeHtml(formatDigits(m.year, d))})</option>`
    )
    .join('');

  const hinduMonthNames = Object.keys(MONTH_SHORT_HI);
  const tithiNumOptions = Array.from({ length: 30 }, (_, i) => i + 1)
    .map((n) => `<option value="${n}">तिथि ${escapeHtml(formatDigits(n, d))}</option>`)
    .join('');

  const familyTypeOptions = Object.values(FAMILY_EVENT_TYPES)
    .map((t) => `<option value="${t.id}">${escapeHtml(t.label)}</option>`)
    .join('');

  const mala = personal.mala;

  container.innerHTML = `
    <div class="stack-md">
      <!-- TOP ROW: 108 JAP MALA + FAMILY TITHI TRACKER -->
      <section class="grid-2">
        <!-- 1. 108-Bead Jap Mala Counter -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="circle-dot"></i> १०८ जप माला काउंटर</h2>
            <span class="badge badge-accent" id="malaStreakBadge">🔥 ${escapeHtml(formatDigits(mala.streak || 0, d))} दिन</span>
          </div>

          <select id="malaMantraSelect" class="select-input" aria-label="मंत्र चुनें">
            ${PRESET_MANTRAS.map(
              (m) => `<option value="${escapeHtml(m)}" ${mala.mantra === m ? 'selected' : ''}>${escapeHtml(m)}</option>`
            ).join('')}
          </select>

          <div class="mala-widget" style="padding:10px 0;">
            <button type="button" class="mala-tap-ring" id="malaTapBtn" aria-label="मनका गिनें">
              <span class="mala-count-num" id="malaBeadCount">${escapeHtml(formatDigits(mala.beads, d))}</span>
              <span class="mala-count-sub">/ ${escapeHtml(formatDigits(108, d))} मनके</span>
            </button>

            <div class="detail-kv-grid" style="width:100%;">
              <div class="detail-kv">
                <div class="detail-kv-label">आज की माला</div>
                <div class="detail-kv-val" id="malaTodayCount">${escapeHtml(formatDigits(mala.malasToday, d))}</div>
              </div>
              <div class="detail-kv">
                <div class="detail-kv-label">कुल पूर्ण माला</div>
                <div class="detail-kv-val" id="malaTotalCount">${escapeHtml(formatDigits(mala.totalMalas, d))}</div>
              </div>
            </div>

            <button type="button" class="btn btn-sm" id="malaResetBtn">
              <i data-lucide="rotate-ccw"></i> वर्तमान मनके रीसेट करें
            </button>
          </div>
        </div>

        <!-- 2. Family Tithi Tracker (Recurring Every Year) -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="heart"></i> परिवार तिथि प्रबंधक</h2>
            <span class="badge badge-family" id="familyCountBadge">${escapeHtml(formatDigits(personal.familyEvents.length, d))}</span>
          </div>
          <p style="font-size:0.82rem; color:var(--text-secondary);">
            जन्म तिथि, विवाह वर्षगाँठ या पुण्यतिथि एक बार सेव करें — कैलेंडर हर संवत में अपने-आप दिखाएगा।
          </p>

          <form id="familyEventForm" class="stack-sm">
            <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:8px;">
              <input type="text" id="famTitleInput" class="text-input" placeholder="नाम / विवरण (जैसे: दादाजी जन्म तिथि)" required>
              <select id="famTypeInput" class="select-input">${familyTypeOptions}</select>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <select id="famMonthInput" class="select-input">
                ${hinduMonthNames.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')}
              </select>
              <select id="famTithiInput" class="select-input">${tithiNumOptions}</select>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">
              <i data-lucide="plus"></i> परिवार तिथि जोड़ें
            </button>
          </form>

          <div class="festival-list" id="familyEventsList" style="max-height:240px; overflow-y:auto; margin-top:4px;"></div>
        </div>
      </section>

      <!-- MIDDLE ROW: BIDIRECTIONAL DATE CONVERTERS -->
      <section class="grid-2">
        <!-- 3. Gregorian to Hindu -->
        <div class="card stack-sm">
          <h2 class="section-title"><i data-lucide="arrow-right-left"></i> अंग्रेजी से हिन्दू तिथि</h2>
          <p style="font-size:0.84rem; color:var(--text-secondary);">कोई भी ग्रेगोरियन तारीख चुनें (${escapeHtml(minDate)} से ${escapeHtml(maxDate)})</p>
          <input
            type="date"
            id="gregToHinduInput"
            class="text-input"
            value="${escapeHtml(store.todayISO)}"
            min="${escapeHtml(minDate)}"
            max="${escapeHtml(maxDate)}"
          >
          <div id="gregToHinduOutput"></div>
        </div>

        <!-- 4. Hindu Month + Tithi to Gregorian -->
        <div class="card stack-sm">
          <h2 class="section-title"><i data-lucide="calendar-search"></i> हिन्दू तिथि से अंग्रेजी तारीख</h2>
          <p style="font-size:0.84rem; color:var(--text-secondary);">माह और तिथि चुनकर सटीक अंग्रेजी दिनांक जानें</p>
          <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:8px;">
            <select id="hinduMonthInput" class="select-input" aria-label="हिन्दू माह">
              ${monthSelectHtml}
            </select>
            <input
              type="text"
              id="hinduTithiInput"
              class="text-input"
              placeholder="तिथि (जैसे 11, 15)"
              inputmode="numeric"
            >
          </div>
          <div id="hinduToGregOutput"></div>
        </div>
      </section>

      <!-- BOTTOM ROW: ANNUAL YEAR MAP -->
      <section class="card stack-sm">
        <div class="section-header" style="margin-bottom:4px;">
          <h2 class="section-title"><i data-lucide="map"></i> वार्षिक माह नक्शा (Year Map)</h2>
          <div class="chip-row" id="yearFilterChips">
            ${years
              .map(
                (y) =>
                  `<button type="button" class="chip ${y === selectedYear ? 'active' : ''}" data-year="${escapeHtml(y)}">संवत ${escapeHtml(formatDigits(y, d))}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="minimap-grid" id="toolsYearMap"></div>
      </section>
    </div>
  `;

  // --- 1. Jap Mala Live Interactive Logic (No full re-render on tap for smooth speed) ---
  const beadEl = container.querySelector('#malaBeadCount');
  const todayEl = container.querySelector('#malaTodayCount');
  const totalEl = container.querySelector('#malaTotalCount');
  const streakEl = container.querySelector('#malaStreakBadge');

  container.querySelector('#malaMantraSelect')?.addEventListener('change', (e) => {
    personal.setMantra(e.target.value);
    showToast(`मंत्र चुना गया: ${e.target.value}`);
  });

  container.querySelector('#malaTapBtn')?.addEventListener('click', () => {
    const state = personal.incrementBead();
    beadEl.textContent = formatDigits(state.beads, d);
    todayEl.textContent = formatDigits(state.malasToday, d);
    totalEl.textContent = formatDigits(state.totalMalas, d);
    streakEl.textContent = `🔥 ${formatDigits(state.streak || 0, d)} दिन`;
    if (state.completedMala) {
      showToast('🙏 १ माला (१०८ जप) पूर्ण हुई!');
    }
  });

  container.querySelector('#malaResetBtn')?.addEventListener('click', () => {
    personal.resetCurrentBeads();
    beadEl.textContent = formatDigits(0, d);
    showToast('वर्तमान मनके शून्य किए गए');
  });

  // --- 2. Family Tithi List & Form ---
  const famListEl = container.querySelector('#familyEventsList');
  const famCountBadge = container.querySelector('#familyCountBadge');

  function renderFamilyList() {
    famCountBadge.textContent = formatDigits(personal.familyEvents.length, d);
    if (personal.familyEvents.length === 0) {
      famListEl.innerHTML = `<div class="detail-kv" style="text-align:center; color:var(--text-secondary);">अभी कोई परिवार तिथि सेव नहीं है।</div>`;
      return;
    }

    famListEl.innerHTML = personal.familyEvents
      .map((ev) => {
        const meta = FAMILY_EVENT_TYPES[ev.type] || FAMILY_EVENT_TYPES.other;
        const nextRow = findNextOccurrenceForFamilyEvent(ev);
        const diff = nextRow ? daysBetweenISO(store.todayISO, nextRow.isoDate) : null;
        const nextText = nextRow
          ? `${formatGregorianShort(nextRow.isoDate, d)}${diff === 0 ? ' (आज)' : diff > 0 ? ` (${formatDigits(diff, d)} दिन)` : ''}`
          : 'डेटा रेंज से बाहर';

        return `
          <div class="festival-item" style="border-left-color:${meta.color}; cursor:default; padding:10px 12px;">
            <button type="button" style="background:none; border:none; text-align:left; flex:1; cursor:pointer; color:inherit;" data-fam-row="${nextRow ? nextRow.id : ''}">
              <div class="festival-title" style="font-size:0.94rem;">${escapeHtml(ev.title)}</div>
              <div class="festival-meta">
                ${escapeHtml(meta.label)} • ${escapeHtml(ev.monthHi)} तिथि ${escapeHtml(formatDigits(ev.tithi, d))} • <strong>${escapeHtml(nextText)}</strong>
              </div>
            </button>
            <button type="button" class="icon-btn" style="width:34px; height:34px; color:var(--danger);" data-fam-del="${escapeHtml(ev.id)}" aria-label="हटाएँ">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        `;
      })
      .join('');

    famListEl.querySelectorAll('[data-fam-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.famRow) return;
        const row = store.rows[Number(btn.dataset.famRow)];
        if (row) openDayModal(row);
      });
    });

    famListEl.querySelectorAll('[data-fam-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        personal.deleteFamilyEvent(btn.dataset.famDel);
        showToast('परिवार तिथि हटाई गई');
        renderFamilyList();
      });
    });

    refreshIcons(famListEl);
  }

  container.querySelector('#familyEventForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const titleInput = container.querySelector('#famTitleInput');
    const type = container.querySelector('#famTypeInput').value;
    const monthHi = container.querySelector('#famMonthInput').value;
    const tithi = container.querySelector('#famTithiInput').value;

    const saved = personal.addFamilyEvent({ title: titleInput.value, type, monthHi, tithi });
    if (saved) {
      titleInput.value = '';
      showToast(`"${saved.title}" सेव किया गया`);
      renderFamilyList();
    }
  });

  renderFamilyList();

  // --- 3. Converter: Gregorian -> Hindu ---
  const gregInput = container.querySelector('#gregToHinduInput');
  const gregOut = container.querySelector('#gregToHinduOutput');

  function runGregToHindu() {
    const val = gregInput.value;
    if (!val) {
      gregOut.innerHTML = '';
      return;
    }
    const row = store.byDate.get(val);
    if (!row) {
      gregOut.innerHTML = `<div class="detail-kv" style="color:var(--warning);">इस तारीख का डेटा उपलब्ध नहीं है।</div>`;
      return;
    }
    gregOut.innerHTML = `
      <div class="detail-kv stack-sm" style="gap:8px;">
        <div>
          <div class="detail-kv-label">${escapeHtml(formatGregorianFullHi(row.isoDate, row.weekday, d))}</div>
          <div class="detail-kv-val" style="font-size:1.15rem; color:var(--accent);">
            ${escapeHtml(row.monthHi)} • तिथि ${escapeHtml(formatDigits(row.tithi, d))}
          </div>
          <div style="font-size:0.82rem; color:var(--text-secondary); margin-top:3px;">
            विक्रम संवत ${escapeHtml(formatDigits(row.vikramYear, d))} • ऋतु: ${escapeHtml(row.ritu || '—')}
            ${row.hasFestival ? `<br><strong style="color:var(--festival);">पर्व: ${escapeHtml(row.combinedNotes)}</strong>` : ''}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-primary" id="convOpenModalBtn">विवरण देखें</button>
          <button type="button" class="btn btn-sm" id="convJumpCalBtn">कैलेंडर में खोलें</button>
        </div>
      </div>
    `;
    gregOut.querySelector('#convOpenModalBtn')?.addEventListener('click', () => openDayModal(row));
    gregOut.querySelector('#convJumpCalBtn')?.addEventListener('click', () => {
      store.setSelectedMonth(row.monthIndex);
      navigate('calendar');
    });
  }

  gregInput.addEventListener('change', runGregToHindu);
  runGregToHindu();

  // --- 4. Converter: Hindu -> Gregorian ---
  const mSelect = container.querySelector('#hinduMonthInput');
  const tInput = container.querySelector('#hinduTithiInput');
  const hOut = container.querySelector('#hinduToGregOutput');

  function runHinduToGreg() {
    const mObj = store.getMonth(Number(mSelect.value));
    const q = tInput.value.trim();
    if (!mObj || !q) {
      hOut.innerHTML = `<div class="detail-kv" style="color:var(--text-secondary);">तिथि संख्या दर्ज करें (जैसे 1 से 30)</div>`;
      return;
    }

    const matches = mObj.rows.filter((r) =>
      r.tithi.split(',').map((s) => s.trim()).includes(q)
    );

    if (matches.length === 0) {
      hOut.innerHTML = `<div class="detail-kv" style="color:var(--warning);">इस माह में तिथि "${escapeHtml(q)}" नहीं मिली।</div>`;
      return;
    }

    hOut.innerHTML = matches
      .map(
        (r) => `
        <button type="button" class="festival-item" style="margin-top:6px; border-left-color:var(--accent);" data-match-id="${r.id}">
          <div class="festival-info">
            <div class="festival-title">${escapeHtml(formatGregorianFullHi(r.isoDate, r.weekday, d))}</div>
            <div class="festival-meta">${escapeHtml(r.monthHi)} • तिथि ${escapeHtml(formatDigits(r.tithi, d))}${r.hasFestival ? ` • ${escapeHtml(r.combinedNotes)}` : ''}</div>
          </div>
          <span class="badge badge-accent">${escapeHtml(formatGregorianShort(r.isoDate, d))}</span>
        </button>
      `
      )
      .join('');

    hOut.querySelectorAll('[data-match-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = store.rows[Number(btn.dataset.matchId)];
        if (row) openDayModal(row);
      });
    });
  }

  mSelect.value = String(store.selectedMonthIndex);
  mSelect.addEventListener('change', runHinduToGreg);
  tInput.addEventListener('input', runHinduToGreg);
  runHinduToGreg();

  // --- 5. Annual Year Map ---
  const mapEl = container.querySelector('#toolsYearMap');

  function renderYearMap(yearStr) {
    const yearMonths = store.months.filter((m) => m.year === yearStr);
    mapEl.innerHTML = yearMonths
      .map(
        (m) => `
        <button type="button" class="minimap-tile ${m.index === store.selectedMonthIndex ? 'active' : ''}" data-month-idx="${m.index}">
          <div class="minimap-name">${escapeHtml(m.shortHi)}</div>
          <div class="minimap-sub">${escapeHtml(m.ritu || '—')} • ${formatDigits(m.festivalCount, d)} पर्व</div>
        </button>
      `
      )
      .join('');

    mapEl.querySelectorAll('[data-month-idx]').forEach((tile) => {
      tile.addEventListener('click', () => {
        store.setSelectedMonth(Number(tile.dataset.monthIdx));
        navigate('calendar');
      });
    });
    refreshIcons(mapEl);
  }

  container.querySelectorAll('#yearFilterChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      selectedYear = chip.dataset.year;
      container.querySelectorAll('#yearFilterChips .chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderYearMap(selectedYear);
    });
  });

  renderYearMap(selectedYear);
}