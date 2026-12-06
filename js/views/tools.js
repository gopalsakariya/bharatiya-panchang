import { MONTH_SHORT_HI } from '../config.js';
import { store } from '../store.js';
import { personal, FAMILY_EVENT_TYPES } from '../personal.js';
import { getDayAstronomy } from '../astronomy.js';
import { loadKathas, openKathaReader } from '../kathas.js';
import { speakCustomText, stopSpeaking, isSpeaking } from '../voice.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianFullHi,
  formatGregorianShort,
  daysBetweenISO,
  parseLocalISO,
  getLocalTodayISO,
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

const MUHURAT_ACTIVITIES = [
  { id: 'griha', label: 'गृह प्रवेश / भूमि पूजन', goodTithis: ['2', '3', '5', '7', '10', '11', '12', '13', '15'] },
  { id: 'vahan', label: 'वाहन / स्वर्ण / संपत्ति क्रय', goodTithis: ['1', '2', '3', '5', '6', '7', '10', '11', '12', '13', '15'] },
  { id: 'vyapar', label: 'नया व्यापार / दुकान मुहूर्त', goodTithis: ['2', '3', '5', '7', '10', '11', '12', '13'] },
  { id: 'vivah', label: 'विवाह / सगाई / मांगलिक उत्सव', goodTithis: ['2', '3', '5', '7', '10', '11', '12', '13'] },
  { id: 'yatra', label: 'शुभ यात्रा / धार्मिक तीर्थ', goodTithis: ['2', '3', '5', '7', '10', '11', '12', '13', '15'] }
];

function findNextOccurrenceForFamilyEvent(ev) {
  const matches = store.rows.filter((r) =>
    personal.getFamilyEventsForRow(r).some((m) => m.id === ev.id)
  );
  if (matches.length === 0) return null;
  return matches.find((r) => r.isoDate >= store.todayISO) || matches[matches.length - 1];
}

function buildSankalpaText(row, astro, { gotra = 'कश्यप', name = 'यजमान', sankalpaGoal = 'सपरिवार सुख-शांति, आरोग्य एवं समृद्धि' } = {}) {
  const tithiNum = Number(String(row.tithi || '1').split(',')[0].trim()) || 1;
  const paksha = tithiNum <= 15 ? 'शुक्लपक्षे' : 'कृष्णपक्षे';
  const ayana = astro.suryaRashi.index >= 10 || astro.suryaRashi.index <= 3 ? 'उत्तरायणे' : 'दक्षिणायने';
  const city = store.location?.name || 'भारतवर्षे';

  return `ॐ विष्णुर्विष्णुर्विष्णुः। श्रीमद्भगवतो महापुरुषस्य विष्णोराज्ञया प्रवर्तमानस्य अद्य ब्रह्मणो द्वितीये परार्धे श्रीश्वेतवाराहकल्पे वैवस्वतमन्वन्तरे अष्टाविंशतितमे कलियुगे कलिप्रथमचरणे जम्बूद्वीपे भरतखण्डे भारतवर्षे आर्यावर्तैकदेशान्तर्गते ${city} क्षेत्रे विक्रम संवत् ${row.vikramYear} (कलियुग वर्ष ${row.kaliYuga}), ${ayana}, ${row.ritu || 'पुण्य'} ऋतौ, महामांगल्यप्रद ${row.monthHi} मासे, ${paksha}, शुभ ${row.tithi} तिथौ, ${row.weekday || 'शुभ'} वासरे, ${astro.nakshatra.nameHi} नक्षत्रे, ${astro.yoga.nameHi} योगे, ${astro.karana.nameHi} करणे, ${astro.chandraRashi.nameHi} राशिस्थिते चन्द्रे, अहं ${gotra} गोत्रोत्पन्नः ${name} शर्मा/वर्मा/गुप्तः मम आत्मनः श्रुतिस्मृतिपुराणोक्त फलप्राप्त्यर्थं तथा ${sankalpaGoal} निमित्तं अद्य पूजनं / जपं / व्रतं अहं करिष्ये॥`;
}

export function renderTools(container, { openDayModal, navigate }) {
  const d = store.useDevanagariDigits;
  const todayRow = store.getTodayRow();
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

  // Build 12-week (84-day) Habit Heatmap data
  const heatmapDays = [];
  for (let i = 83; i >= 0; i--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const iso = getLocalTodayISO(dt);
    const malas = mala.history?.[iso] || 0;
    const vrat = personal.isVratDone(iso) ? 1 : 0;
    const level = Math.min(4, malas + vrat * 2);
    heatmapDays.push({ iso, malas, vrat, level });
  }

  container.innerHTML = `
    <div class="stack-md">
      <!-- ROW 1: 108 JAP MALA (WITH WEB AUDIO TEMPLE BELL) + SHUBH MUHURAT FINDER -->
      <section class="grid-2">
        <!-- 1. 108-Bead Jap Mala Counter -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="circle-dot"></i> १०८ जप माला काउंटर</h2>
            <div style="display:flex; gap:6px; align-items:center;">
              <button type="button" class="icon-btn" id="malaSoundToggleBtn" style="width:34px; height:34px;" title="मंदिर घंटी व मनका ध्वनि चालू/बंद">
                <i data-lucide="${mala.soundEnabled ? 'volume-2' : 'volume-x'}"></i>
              </button>
              <span class="badge badge-accent" id="malaStreakBadge">🔥 ${escapeHtml(formatDigits(mala.streak || 0, d))} दिन</span>
            </div>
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

        <!-- 2. Shubh Muhurat Finder -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="sparkles"></i> शुभ मुहूर्त खोजक</h2>
            <span class="badge badge-good">पञ्चाङ्ग आधारित</span>
          </div>
          <p style="font-size:0.82rem; color:var(--text-secondary);">
            तिथि, नक्षत्र, योग व वार के अनुसार आगामी शुभ मुहूर्त खोजें (पंचक व अमावस्या वर्जित)।
          </p>

          <div style="display:grid; grid-template-columns:1.25fr 1fr; gap:8px;">
            <select id="muhuratActivitySelect" class="select-input">
              ${MUHURAT_ACTIVITIES.map(
                (a) => `<option value="${a.id}">${escapeHtml(a.label)}</option>`
              ).join('')}
            </select>
            <select id="muhuratMonthSelect" class="select-input">
              <option value="upcoming">आगामी ९० दिन</option>
              ${monthSelectHtml}
            </select>
          </div>

          <div class="festival-list" id="muhuratResultsList" style="max-height:270px; overflow-y:auto;"></div>
        </div>
      </section>

      <!-- ROW 2: LIVE PUJA SANKALPA GENERATOR + OFFLINE VRAT KATHA & STOTRA LIBRARY -->
      <section class="grid-2">
        <!-- 3. Live Puja Sankalpa Generator -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="scroll"></i> लाइव पूजा संकल्प जनरेटर</h2>
            <span class="badge badge-accent">${escapeHtml(store.location.name)}</span>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <input type="text" id="sankalpaGotraInput" class="text-input" placeholder="गोत्र (जैसे: कश्यप)" value="कश्यप">
            <input type="text" id="sankalpaNameInput" class="text-input" placeholder="संकल्पकर्ता का नाम" value="यजमान">
          </div>
          <input type="text" id="sankalpaGoalInput" class="text-input" placeholder="उद्देश्य" value="सपरिवार सुख-शांति, आरोग्य एवं समृद्धि">

          <div id="sankalpaOutputBox" class="sankalpa-box"></div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="sankalpaCopyBtn">
              <i data-lucide="copy"></i> संकल्प कॉपी करें
            </button>
            <button type="button" class="btn btn-soft btn-sm" id="sankalpaListenBtn">
              <i data-lucide="volume-2"></i> सुनें
            </button>
          </div>
        </div>

        <!-- 4. Offline Vrat Katha, Aarti & Chalisa Library -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="book-open"></i> व्रत कथा, आरती एवं चालीसा</h2>
            <span class="badge badge-festival">ऑफलाइन संग्रह</span>
          </div>
          <p style="font-size:0.82rem; color:var(--text-secondary);">
            एकादशी, सत्यनारायण, प्रदोष, संकष्टी चतुर्थी कथा, श्री गणेश आरती और हनुमान चालीसा।
          </p>
          <div class="festival-list" id="kathaLibraryList" style="max-height:310px; overflow-y:auto;"></div>
        </div>
      </section>

      <!-- ROW 3: FAMILY TITHI MANAGER + TITHI AGE / INTERVAL CALCULATOR -->
      <section class="grid-2">
        <!-- 5. Family Tithi Tracker (Recurring Every Year) -->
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

          <div class="festival-list" id="familyEventsList" style="max-height:220px; overflow-y:auto; margin-top:4px;"></div>
        </div>

        <!-- 6. Tithi Age & Interval Calculator -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="hourglass"></i> तिथि अंतराल एवं आयु गणक</h2>
            <span class="badge">तिथि • मास • दिन</span>
          </div>
          <p style="font-size:0.82rem; color:var(--text-secondary);">
            किन्हीं दो तारीखों के बीच कुल हिन्दू तिथियाँ, चंद्र मास और अंग्रेजी दिनों की सटीक गणना करें।
          </p>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div class="dropdown-field">
              <label class="dropdown-label" for="intervalStartInput">प्रारंभ दिनांक</label>
              <input type="date" id="intervalStartInput" class="text-input" value="${escapeHtml(minDate)}" min="${escapeHtml(minDate)}" max="${escapeHtml(maxDate)}">
            </div>
            <div class="dropdown-field">
              <label class="dropdown-label" for="intervalEndInput">अंतिम दिनांक</label>
              <input type="date" id="intervalEndInput" class="text-input" value="${escapeHtml(store.todayISO)}" min="${escapeHtml(minDate)}" max="${escapeHtml(maxDate)}">
            </div>
          </div>

          <div id="intervalOutputBox"></div>
        </div>
      </section>

      <!-- ROW 4: BIDIRECTIONAL DATE CONVERTERS -->
      <section class="grid-2">
        <!-- 7. Gregorian to Hindu -->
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

        <!-- 8. Hindu Month + Tithi to Gregorian -->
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

      <!-- ROW 5: SADHANA & VRAT HABIT HEATMAP + EMBED WIDGET -->
      <section class="card stack-sm">
        <div class="section-header" style="margin-bottom:2px;">
          <h2 class="section-title"><i data-lucide="flame"></i> साधना, जप एवं व्रत हीटमैप (पिछले १२ सप्ताह)</h2>
          <button type="button" class="btn btn-sm btn-soft" id="openWidgetBuilderBtn">
            <i data-lucide="code-2"></i> लाइव वेबसाइट विजेट
          </button>
        </div>

        <div class="habit-heatmap-grid">
          ${heatmapDays
            .map(
              (cell) =>
                `<div class="habit-cell level-${cell.level}" title="${escapeHtml(cell.iso)}: ${formatDigits(cell.malas, d)} माला${cell.vrat ? ' + व्रत पूर्ण ✓' : ''}"></div>`
            )
            .join('')}
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:0.76rem; color:var(--text-secondary);">
          <span>कुल पूर्ण व्रत: <strong>${formatDigits(personal.vratLog.size, d)}</strong> • कुल जप माला: <strong>${formatDigits(mala.totalMalas, d)}</strong></span>
          <span style="display:inline-flex; align-items:center; gap:4px;">कम <span class="habit-cell level-0"></span><span class="habit-cell level-1"></span><span class="habit-cell level-2"></span><span class="habit-cell level-4"></span> अधिक</span>
        </div>
      </section>

      <!-- ROW 6: ANNUAL YEAR MAP -->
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

  // --- 1. Jap Mala Live Interactive Logic + Web Audio Temple Bell ---
  const beadEl = container.querySelector('#malaBeadCount');
  const todayEl = container.querySelector('#malaTodayCount');
  const totalEl = container.querySelector('#malaTotalCount');
  const streakEl = container.querySelector('#malaStreakBadge');
  const soundBtn = container.querySelector('#malaSoundToggleBtn');

  soundBtn?.addEventListener('click', () => {
    const enabled = personal.toggleMalaSound();
    soundBtn.innerHTML = `<i data-lucide="${enabled ? 'volume-2' : 'volume-x'}"></i>`;
    refreshIcons(soundBtn);
    showToast(enabled ? 'मंदिर घंटी व मनका ध्वनि चालू' : 'ध्वनि बंद की गई');
  });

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
      showToast('🔔 १ माला (१०८ जप) पूर्ण हुई!');
    }
  });

  container.querySelector('#malaResetBtn')?.addEventListener('click', () => {
    personal.resetCurrentBeads();
    beadEl.textContent = formatDigits(0, d);
    showToast('वर्तमान मनके शून्य किए गए');
  });

  // --- 2. Shubh Muhurat Finder ---
  const actSelect = container.querySelector('#muhuratActivitySelect');
  const mFilterSelect = container.querySelector('#muhuratMonthSelect');
  const muhuratListEl = container.querySelector('#muhuratResultsList');

  function runMuhuratFinder() {
    const act = MUHURAT_ACTIVITIES.find((a) => a.id === actSelect.value) || MUHURAT_ACTIVITIES[0];
    const scope = mFilterSelect.value;

    let pool = store.rows.filter((r) => r.isoDate && r.isoDate >= store.todayISO);
    if (scope !== 'upcoming') {
      pool = store.rows.filter((r) => r.monthIndex === Number(scope));
    } else {
      pool = pool.slice(0, 90);
    }

    const matches = pool
      .map((r) => {
        const tithis = String(r.tithi || '').split(',').map((t) => t.trim());
        if (tithis.includes('30') || tithis.includes('14')) return null; // Exclude Amavasya & Chaturdashi
        if (!tithis.some((t) => act.goodTithis.includes(t))) return null;

        const astro = getDayAstronomy(r.isoDate, store.location.lat, store.location.lng);
        if (astro.isPanchak) return null;
        if (!astro.nakshatra.isAuspicious && !astro.yoga.isAuspicious) return null;

        return { row: r, astro };
      })
      .filter(Boolean)
      .slice(0, 14);

    if (matches.length === 0) {
      muhuratListEl.innerHTML = `<div class="detail-kv" style="text-align:center; color:var(--text-secondary);">इस अवधि में कोई शुद्ध मुहूर्त नहीं मिला।</div>`;
      return;
    }

    muhuratListEl.innerHTML = matches
      .map(
        ({ row, astro }) => `
        <button type="button" class="festival-item" style="border-left-color:var(--success); padding:10px 12px;" data-muh-row="${row.id}">
          <div class="festival-info">
            <div class="festival-title" style="font-size:0.9rem;">
              ${escapeHtml(formatGregorianFullHi(row.isoDate, row.weekday, d))}
            </div>
            <div class="festival-meta">
              ${escapeHtml(row.monthHi)} तिथि ${escapeHtml(formatDigits(row.tithi, d))} • नक्षत्र: <strong>${escapeHtml(astro.nakshatra.nameHi)}</strong> • योग: ${escapeHtml(astro.yoga.nameHi)}
            </div>
          </div>
          <span class="badge badge-good">शुभ</span>
        </button>
      `
      )
      .join('');

    muhuratListEl.querySelectorAll('[data-muh-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = store.rows[Number(btn.dataset.muhRow)];
        if (r) openDayModal(r);
      });
    });
  }

  actSelect?.addEventListener('change', runMuhuratFinder);
  mFilterSelect?.addEventListener('change', runMuhuratFinder);
  runMuhuratFinder();

  // --- 3. Live Puja Sankalpa Generator ---
  const gotraInp = container.querySelector('#sankalpaGotraInput');
  const nameInp = container.querySelector('#sankalpaNameInput');
  const goalInp = container.querySelector('#sankalpaGoalInput');
  const sankalpaBox = container.querySelector('#sankalpaOutputBox');

  function updateSankalpa() {
    if (!todayRow || !sankalpaBox) return;
    const astro = getDayAstronomy(todayRow.isoDate, store.location.lat, store.location.lng);
    const text = buildSankalpaText(todayRow, astro, {
      gotra: gotraInp.value.trim() || 'कश्यप',
      name: nameInp.value.trim() || 'यजमान',
      sankalpaGoal: goalInp.value.trim() || 'सपरिवार सुख-शांति एवं आरोग्य'
    });
    sankalpaBox.textContent = text;
  }

  gotraInp?.addEventListener('input', updateSankalpa);
  nameInp?.addEventListener('input', updateSankalpa);
  goalInp?.addEventListener('input', updateSankalpa);
  updateSankalpa();

  container.querySelector('#sankalpaCopyBtn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(sankalpaBox.textContent);
      showToast('पूजा संकल्प कॉपी किया गया!');
    } catch {
      showToast('कॉपी करने में त्रुटि हुई');
    }
  });

  const sankalpaListenBtn = container.querySelector('#sankalpaListenBtn');
  sankalpaListenBtn?.addEventListener('click', () => {
    const started = speakCustomText(sankalpaBox.textContent, {
      onEnd: () => {
        sankalpaListenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
        refreshIcons(sankalpaListenBtn);
      }
    });
    if (started) {
      sankalpaListenBtn.innerHTML = '<i data-lucide="square"></i> रोकें';
      refreshIcons(sankalpaListenBtn);
    } else {
      sankalpaListenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
      refreshIcons(sankalpaListenBtn);
    }
  });

  // --- 4. Offline Vrat Katha, Aarti & Chalisa Library ---
  const kathaListEl = container.querySelector('#kathaLibraryList');
  loadKathas().then((kathas) => {
    if (!kathaListEl) return;
    if (kathas.length === 0) {
      kathaListEl.innerHTML = `<div class="detail-kv" style="text-align:center;">कथा डेटा लोड नहीं हो सका।</div>`;
      return;
    }

    kathaListEl.innerHTML = kathas
      .map(
        (k, idx) => `
        <button type="button" class="festival-item" style="padding:10px 12px;" data-katha-idx="${idx}">
          <div class="festival-info">
            <div class="festival-title" style="font-size:0.92rem;">${escapeHtml(k.title)}</div>
            <div class="festival-meta">${escapeHtml(k.summary)}</div>
          </div>
          <span class="badge badge-festival">${escapeHtml(k.category)}</span>
        </button>
      `
      )
      .join('');

    kathaListEl.querySelectorAll('[data-katha-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = kathas[Number(btn.dataset.kathaIdx)];
        if (k) openKathaReader(k);
      });
    });
  });

  // --- 5. Family Tithi List & Form ---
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

  // --- 6. Tithi Age & Interval Calculator ---
  const intStart = container.querySelector('#intervalStartInput');
  const intEnd = container.querySelector('#intervalEndInput');
  const intOut = container.querySelector('#intervalOutputBox');

  function runIntervalCalc() {
    const r1 = store.byDate.get(intStart.value);
    const r2 = store.byDate.get(intEnd.value);
    if (!r1 || !r2) {
      intOut.innerHTML = `<div class="detail-kv" style="color:var(--warning);">दोनों तिथियाँ उपलब्ध रेंज में चुनें।</div>`;
      return;
    }

    const totalDays = Math.abs(daysBetweenISO(r1.isoDate, r2.isoDate) || 0);
    const totalTithiRows = Math.abs(r2.id - r1.id);
    const lunarMonths = Math.floor(totalTithiRows / 29.53);
    const remTithis = Math.round(totalTithiRows % 29.53);

    intOut.innerHTML = `
      <div class="detail-kv stack-sm" style="gap:6px;">
        <div class="detail-kv-label">${escapeHtml(r1.monthHi)} तिथि ${escapeHtml(formatDigits(r1.tithi, d))} → ${escapeHtml(r2.monthHi)} तिथि ${escapeHtml(formatDigits(r2.tithi, d))}</div>
        <div class="detail-kv-val" style="color:var(--accent); font-size:1.1rem;">
          ${formatDigits(lunarMonths, d)} चंद्र मास, ${formatDigits(remTithis, d)} तिथि (${formatDigits(totalDays, d)} अंग्रेजी दिन)
        </div>
      </div>
    `;
  }

  intStart?.addEventListener('change', runIntervalCalc);
  intEnd?.addEventListener('change', runIntervalCalc);
  runIntervalCalc();

  // --- 7. Converter: Gregorian -> Hindu ---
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
    const astro = getDayAstronomy(row.isoDate, store.location.lat, store.location.lng);
    gregOut.innerHTML = `
      <div class="detail-kv stack-sm" style="gap:8px;">
        <div>
          <div class="detail-kv-label">${escapeHtml(formatGregorianFullHi(row.isoDate, row.weekday, d))}</div>
          <div class="detail-kv-val" style="font-size:1.15rem; color:var(--accent);">
            ${escapeHtml(row.monthHi)} • तिथि ${escapeHtml(formatDigits(row.tithi, d))}
          </div>
          <div style="font-size:0.82rem; color:var(--text-secondary); margin-top:3px;">
            संवत ${escapeHtml(formatDigits(row.vikramYear, d))} • नक्षत्र: ${escapeHtml(astro.nakshatra.nameHi)} • योग: ${escapeHtml(astro.yoga.nameHi)}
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

  // --- 8. Converter: Hindu -> Gregorian ---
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

  // --- 9. Widget Builder Link ---
  container.querySelector('#openWidgetBuilderBtn')?.addEventListener('click', () => navigate('widget'));

  // --- 10. Annual Year Map ---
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