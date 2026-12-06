import { MONTH_SHORT_HI } from '../config.js';
import { store } from '../store.js';
import { personal, FAMILY_EVENT_TYPES } from '../personal.js';
import { getDayAstronomy, getSamvatsaraInfo } from '../astronomy.js';
import {
  NAKSHATRA_LIST,
  calculateJanmaKundli,
  calculateAshtakootaMilan
} from '../jyotish.js';
import { isDronePlaying, toggleTanpuraDrone } from '../audio.js';
import {
  searchGlobalLocations,
  loadOfflineGitaBundle,
  fetchGitaVerse
} from '../apiExtras.js';
import { loadKathas, openKathaReader } from '../kathas.js';
import { speakCustomText } from '../voice.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianFullHi,
  formatGregorianShort,
  daysBetweenISO,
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
  'ॐ भूर्भुवः स्वः (गायत्री मंत्र)',
  'ॐ श्री महालक्ष्म्यै नमः'
];

const MALA_TARGETS = [11, 21, 51, 108, 1008];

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
  const samvatsara = getSamvatsaraInfo(row.vikramYear);
  const samvatsaraPart = samvatsara.nameHi ? `${samvatsara.nameHi} नाम संवत्सरे, ` : '';

  return `ॐ विष्णुर्विष्णुर्विष्णुः। श्रीमद्भगवतो महापुरुषस्य विष्णोराज्ञया प्रवर्तमानस्य अद्य ब्रह्मणो द्वितीये परार्धे श्रीश्वेतवाराहकल्पे वैवस्वतमन्वन्तरे अष्टाविंशतितमे कलियुगे कलिप्रथमचरणे जम्बूद्वीपे भरतखण्डे भारतवर्षे आर्यावर्तैकदेशान्तर्गते ${city} क्षेत्रे विक्रम संवत् ${row.vikramYear} (कलियुग वर्ष ${row.kaliYuga}), ${samvatsaraPart}${ayana}, ${row.ritu || 'पुण्य'} ऋतौ, महामांगल्यप्रद ${row.monthHi} मासे, ${paksha}, शुभ ${row.tithi} तिथौ, ${row.weekday || 'शुभ'} वासरे, ${astro.nakshatra.nameHi} नक्षत्रे, ${astro.yoga.nameHi} योगे, ${astro.karana.nameHi} करणे, ${astro.chandraRashi.nameHi} राशिस्थिते चन्द्रे, अहं ${gotra} गोत्रोत्पन्नः ${name} शर्मा/वर्मा/गुप्तः मम आत्मनः श्रुतिस्मृतिपुराणोक्त फलप्राप्त्यर्थं तथा ${sankalpaGoal} निमित्तं अद्य पूजनं / जपं / व्रतं अहं करिष्ये॥`;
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

  const nakOptionsHtml = NAKSHATRA_LIST.map(
    (name, idx) => `<option value="${idx}">${escapeHtml(name)}</option>`
  ).join('');

  const padaOptionsHtml = [1, 2, 3, 4]
    .map((p) => `<option value="${p}">पद ${escapeHtml(formatDigits(p, d))}</option>`)
    .join('');

  const mala = personal.mala;
  const targetBeads = Number(mala.targetBeads) || 108;
  const droneActive = isDronePlaying();
  const jp = personal.janmaProfile;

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
      <!-- ROW 1: JAP MALA (WITH TEMPLE BELL + TANPURA/OM DRONE + TARGETS) & SHUBH MUHURAT FINDER -->
      <section class="grid-2">
        <!-- 1. Jap Mala Counter -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="circle-dot"></i> जप माला एवं नाद साधना</h2>
            <div style="display:flex; gap:6px; align-items:center;">
              <button type="button" class="btn btn-sm ${droneActive ? 'btn-primary' : 'btn-soft'}" id="malaDroneToggleBtn" style="padding:5px 10px; font-size:0.76rem;" title="तानपुरा व ॐ श्रुति नाद चालू/बंद">
                <i data-lucide="music"></i> ${droneActive ? 'ॐ नाद चालू' : 'ॐ नाद'}
              </button>
              <button type="button" class="icon-btn" id="malaSoundToggleBtn" style="width:34px; height:34px;" title="मंदिर घंटी व मनका ध्वनि चालू/बंद">
                <i data-lucide="${mala.soundEnabled ? 'volume-2' : 'volume-x'}"></i>
              </button>
              <span class="badge badge-accent" id="malaStreakBadge">🔥 ${escapeHtml(formatDigits(mala.streak || 0, d))} दिन</span>
            </div>
          </div>

          <div style="display:grid; grid-template-columns:1.4fr 0.8fr; gap:8px;">
            <select id="malaMantraSelect" class="select-input" aria-label="मंत्र चुनें">
              ${PRESET_MANTRAS.map(
                (m) => `<option value="${escapeHtml(m)}" ${mala.mantra === m ? 'selected' : ''}>${escapeHtml(m)}</option>`
              ).join('')}
            </select>
            <select id="malaTargetSelect" class="select-input" aria-label="मनका लक्ष्य">
              ${MALA_TARGETS.map(
                (t) => `<option value="${t}" ${targetBeads === t ? 'selected' : ''}>${escapeHtml(formatDigits(t, d))} मनके</option>`
              ).join('')}
            </select>
          </div>

          <div class="mala-widget" style="padding:10px 0;">
            <button type="button" class="mala-tap-ring" id="malaTapBtn" aria-label="मनका गिनें">
              <span class="mala-count-num" id="malaBeadCount">${escapeHtml(formatDigits(mala.beads, d))}</span>
              <span class="mala-count-sub" id="malaTargetLabel">/ ${escapeHtml(formatDigits(targetBeads, d))} मनके</span>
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

      <!-- ROW 2: JANMA RASHI & NAKSHATRA CALCULATOR + 36-GUNA ASHTAKOOTA KUNDLI MILAN -->
      <section class="grid-2">
        <!-- 3. Janma Rashi & Nakshatra Calculator -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="moon-star"></i> जन्म राशि व नक्षत्र गणक</h2>
            ${jp.enabled ? `<span class="badge badge-good">प्रोफ़ाइल सक्रिय ✓</span>` : '<span class="badge">ताराबल हेतु</span>'}
          </div>
          <p style="font-size:0.82rem; color:var(--text-secondary);">
            जन्म दिनांक, समय व स्थान भरें — अपनी जन्म राशि, नक्षत्र, गण, नाड़ी, योनि जानें और दैनिक ताराबल सक्रिय करें।
          </p>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <input type="text" id="janmaNameInput" class="text-input" placeholder="आपका नाम (वैकल्पिक)" value="${escapeHtml(jp.name || '')}">
            <div style="display:flex; gap:6px;">
              <input type="text" id="janmaPlaceInput" class="text-input" placeholder="जन्म शहर खोजें..." value="${escapeHtml(jp.placeName || 'अहमदाबाद')}">
              <button type="button" class="btn btn-sm btn-soft" id="janmaPlaceSearchBtn" title="शहर खोजें">
                <i data-lucide="search"></i>
              </button>
            </div>
          </div>

          <div id="janmaPlaceResults" class="chip-row chip-wrap hidden"></div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div class="dropdown-field">
              <label class="dropdown-label" for="janmaDateInput">जन्म दिनांक</label>
              <input type="date" id="janmaDateInput" class="text-input" value="${escapeHtml(jp.birthDate || '1995-01-01')}">
            </div>
            <div class="dropdown-field">
              <label class="dropdown-label" for="janmaTimeInput">जन्म समय (IST)</label>
              <input type="time" id="janmaTimeInput" class="text-input" value="${escapeHtml(jp.birthTime || '12:00')}">
            </div>
          </div>

          <div id="janmaResultBox"></div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="saveJanmaProfileBtn">
              <i data-lucide="check-circle-2"></i> दैनिक ताराबल में सेव करें
            </button>
            ${
              jp.enabled
                ? `<button type="button" class="btn btn-sm" id="clearJanmaProfileBtn" style="color:var(--danger);">हटाएँ</button>`
                : ''
            }
          </div>
        </div>

        <!-- 4. Ashtakoota 36-Guna Kundli Milan -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="heart-handshake"></i> अष्टकूट ३६ गुण मिलान</h2>
            <span class="badge badge-festival">कुंडली मिलान</span>
          </div>
          <p style="font-size:0.82rem; color:var(--text-secondary);">
            कन्या एवं वर के जन्म नक्षत्र और चरण चुनकर ३६ गुणों (वर्ण, वश्य, तारा, योनि, मैत्री, गण, भकूट, नाड़ी) की गणना करें।
          </p>

          <div class="grid-2" style="gap:8px;">
            <div class="detail-kv stack-sm" style="gap:6px;">
              <span class="detail-kv-label">कन्या (वधू) नक्षत्र व पद</span>
              <select id="milanBrideNak" class="select-input" style="padding:8px 10px; font-size:0.88rem;">${nakOptionsHtml}</select>
              <select id="milanBridePada" class="select-input" style="padding:8px 10px; font-size:0.88rem;">${padaOptionsHtml}</select>
            </div>
            <div class="detail-kv stack-sm" style="gap:6px;">
              <span class="detail-kv-label">वर (दूल्हा) नक्षत्र व पद</span>
              <select id="milanGroomNak" class="select-input" style="padding:8px 10px; font-size:0.88rem;">${nakOptionsHtml}</select>
              <select id="milanGroomPada" class="select-input" style="padding:8px 10px; font-size:0.88rem;">${padaOptionsHtml}</select>
            </div>
          </div>

          <div id="milanOutputBox"></div>
        </div>
      </section>

      <!-- ROW 3: LIVE PUJA SANKALPA GENERATOR + 700-SHLOKA BHAGAVAD GITA EXPLORER -->
      <section class="grid-2">
        <!-- 5. Live Puja Sankalpa Generator -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="scroll"></i> लाइव पूजा संकल्प जनरेटर</h2>
            <span class="badge badge-accent">${escapeHtml(store.location.name)}</span>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <input type="text" id="sankalpaGotraInput" class="text-input" placeholder="गोत्र (जैसे: कश्यप)" value="कश्यप">
            <input type="text" id="sankalpaNameInput" class="text-input" placeholder="संकल्पकर्ता का नाम" value="${escapeHtml(jp.name || 'यजमान')}">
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

        <!-- 6. Complete 18-Adhyaya / 700-Shloka Bhagavad Gita Explorer -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="book-open-check"></i> श्रीमद्भगवद्गीता (७०० श्लोक)</h2>
            <span class="badge badge-accent">१८ अध्याय</span>
          </div>

          <div style="display:grid; grid-template-columns:1.3fr 0.7fr; gap:8px;">
            <select id="gitaChapterSelect" class="select-input"></select>
            <select id="gitaVerseSelect" class="select-input"></select>
          </div>

          <div id="gitaVerseDisplayBox" class="sankalpa-box" style="min-height:145px;">
            श्लोक लोड हो रहा है...
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" id="gitaPrevVerseBtn">
              <i data-lucide="chevron-left"></i> पिछला
            </button>
            <button type="button" class="btn btn-soft btn-sm" id="gitaNextVerseBtn">
              अगला <i data-lucide="chevron-right"></i>
            </button>
            <button type="button" class="btn btn-sm" id="gitaExplorerListenBtn">
              <i data-lucide="volume-2"></i> सुनें
            </button>
            <button type="button" class="btn btn-sm" id="gitaExplorerCopyBtn">
              <i data-lucide="copy"></i> कॉपी
            </button>
          </div>
        </div>
      </section>

      <!-- ROW 4: OFFLINE VRAT KATHA & STOTRA LIBRARY + TEERTH & JYOTIRLINGA DIRECTORY -->
      <section class="grid-2">
        <!-- 7. Offline Vrat Katha, Aarti, Chalisa & Stotra Library -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="book-open"></i> व्रत कथा, आरती, चालीसा व स्तोत्र</h2>
            <span class="badge badge-festival">ऑफलाइन संग्रह</span>
          </div>
          <div class="festival-list" id="kathaLibraryList" style="max-height:320px; overflow-y:auto;"></div>
        </div>

        <!-- 8. Pilgrimage & 12 Jyotirlinga / Char Dham / Shakti Peetha Directory -->
        <div class="card stack-sm">
          <div class="section-header" style="margin-bottom:2px;">
            <h2 class="section-title"><i data-lucide="landmark"></i> द्वादश ज्योतिर्लिंग एवं तीर्थ दर्शन</h2>
            <span class="badge badge-accent">१-टैप पंचांग समय</span>
          </div>
          <p style="font-size:0.82rem; color:var(--text-secondary);">
            किसी भी तीर्थ या ज्योतिर्लिंग पर टैप करें — उस पवित्र धाम का सूर्योदय व चौघड़िया तुरंत सक्रिय हो जाएगा।
          </p>
          <div class="festival-list" id="teerthDirectoryList" style="max-height:285px; overflow-y:auto;"></div>
        </div>
      </section>

      <!-- ROW 5: FAMILY TITHI MANAGER + TITHI AGE / INTERVAL CALCULATOR -->
      <section class="grid-2">
        <!-- 9. Family Tithi Tracker -->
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

        <!-- 10. Tithi Age & Interval Calculator -->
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

      <!-- ROW 6: BIDIRECTIONAL DATE CONVERTERS -->
      <section class="grid-2">
        <!-- 11. Gregorian to Hindu -->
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

        <!-- 12. Hindu Month + Tithi to Gregorian -->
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

      <!-- ROW 7: SADHANA & VRAT HABIT HEATMAP + EMBED WIDGET -->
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

      <!-- ROW 8: 60-YEAR SAMVATSARA REFERENCE + ANNUAL YEAR MAP -->
      <section class="card stack-sm">
        <div class="section-header" style="margin-bottom:4px;">
          <h2 class="section-title"><i data-lucide="map"></i> वार्षिक माह नक्शा एवं ६० संवत्सर चक्र</h2>
          <div class="chip-row" id="yearFilterChips">
            ${years
              .map(
                (y) =>
                  `<button type="button" class="chip ${y === selectedYear ? 'active' : ''}" data-year="${escapeHtml(y)}">संवत ${escapeHtml(formatDigits(y, d))}</button>`
              )
              .join('')}
          </div>
        </div>
        <div id="samvatsaraBannerSlot"></div>
        <div class="minimap-grid" id="toolsYearMap"></div>
      </section>
    </div>
  `;

  // --- 1. Jap Mala + Temple Bell + Tanpura/Om Drone ---
  const beadEl = container.querySelector('#malaBeadCount');
  const targetLabelEl = container.querySelector('#malaTargetLabel');
  const todayEl = container.querySelector('#malaTodayCount');
  const totalEl = container.querySelector('#malaTotalCount');
  const streakEl = container.querySelector('#malaStreakBadge');
  const soundBtn = container.querySelector('#malaSoundToggleBtn');
  const droneBtn = container.querySelector('#malaDroneToggleBtn');

  droneBtn?.addEventListener('click', () => {
    const active = toggleTanpuraDrone();
    droneBtn.className = `btn btn-sm ${active ? 'btn-primary' : 'btn-soft'}`;
    droneBtn.innerHTML = `<i data-lucide="music"></i> ${active ? 'ॐ नाद चालू' : 'ॐ नाद'}`;
    refreshIcons(droneBtn);
    showToast(active ? 'तानपुरा एवं ॐ श्रुति नाद प्रारंभ' : 'ॐ नाद बंद किया गया');
  });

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

  container.querySelector('#malaTargetSelect')?.addEventListener('change', (e) => {
    const val = Number(e.target.value) || 108;
    personal.setMalaTarget(val);
    beadEl.textContent = formatDigits(personal.mala.beads, d);
    if (targetLabelEl) targetLabelEl.textContent = `/ ${formatDigits(val, d)} मनके`;
  });

  container.querySelector('#malaTapBtn')?.addEventListener('click', () => {
    const state = personal.incrementBead();
    beadEl.textContent = formatDigits(state.beads, d);
    todayEl.textContent = formatDigits(state.malasToday, d);
    totalEl.textContent = formatDigits(state.totalMalas, d);
    streakEl.textContent = `🔥 ${formatDigits(state.streak || 0, d)} दिन`;
    if (state.completedMala) {
      showToast(`🔔 १ माला (${formatDigits(state.targetBeads, d)} जप) पूर्ण हुई!`);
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
        if (tithis.includes('30') || tithis.includes('14')) return null;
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

  // --- 3. Janma Rashi & Nakshatra Calculator ---
  let janmaLat = jp.lat ?? 23.0225;
  let janmaLng = jp.lng ?? 72.5714;
  let lastCalculatedKundli = null;

  const jNameInp = container.querySelector('#janmaNameInput');
  const jPlaceInp = container.querySelector('#janmaPlaceInput');
  const jPlaceRes = container.querySelector('#janmaPlaceResults');
  const jDateInp = container.querySelector('#janmaDateInput');
  const jTimeInp = container.querySelector('#janmaTimeInput');
  const jOutBox = container.querySelector('#janmaResultBox');

  function updateJanmaCalc() {
    if (!jDateInp || !jOutBox) return;
    const res = calculateJanmaKundli(jDateInp.value, jTimeInp.value, janmaLng);
    lastCalculatedKundli = res;

    jOutBox.innerHTML = `
      <div class="detail-kv-grid">
        <div class="detail-kv">
          <div class="detail-kv-label">जन्म राशि (चंद्र राशि)</div>
          <div class="detail-kv-val" style="color:var(--accent);">${res.rashiEmoji} ${escapeHtml(res.rashiName)} (स्वामी: ${escapeHtml(res.rashiLord)})</div>
        </div>
        <div class="detail-kv">
          <div class="detail-kv-label">जन्म नक्षत्र एवं चरण</div>
          <div class="detail-kv-val">${escapeHtml(res.nakshatraName)} • पद ${escapeHtml(formatDigits(res.pada, d))}</div>
        </div>
        <div class="detail-kv">
          <div class="detail-kv-label">गण एवं नाड़ी</div>
          <div class="detail-kv-val">${escapeHtml(res.gana)} • ${escapeHtml(res.nadi)}</div>
        </div>
        <div class="detail-kv">
          <div class="detail-kv-label">योनि एवं वश्य</div>
          <div class="detail-kv-val">${escapeHtml(res.yoni)} • ${escapeHtml(res.vashya)}</div>
        </div>
      </div>
    `;
  }

  container.querySelector('#janmaPlaceSearchBtn')?.addEventListener('click', async () => {
    const q = jPlaceInp.value.trim();
    if (q.length < 2) return;
    jPlaceRes.classList.remove('hidden');
    jPlaceRes.innerHTML = `<span class="badge">खोज रहा है...</span>`;
    const places = await searchGlobalLocations(q, 10);
    if (places.length === 0) {
      jPlaceRes.innerHTML = `<span class="badge">कोई शहर नहीं मिला</span>`;
      return;
    }
    jPlaceRes.innerHTML = places
      .map(
        (p, idx) =>
          `<button type="button" class="chip" data-jplace-idx="${idx}">${escapeHtml(p.name)}</button>`
      )
      .join('');
    jPlaceRes.querySelectorAll('[data-jplace-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = places[Number(btn.dataset.jplaceIdx)];
        janmaLat = chosen.lat;
        janmaLng = chosen.lng;
        jPlaceInp.value = chosen.name;
        jPlaceRes.classList.add('hidden');
        updateJanmaCalc();
      });
    });
  });

  jDateInp?.addEventListener('change', updateJanmaCalc);
  jTimeInp?.addEventListener('change', updateJanmaCalc);
  updateJanmaCalc();

  container.querySelector('#saveJanmaProfileBtn')?.addEventListener('click', () => {
    if (!lastCalculatedKundli) return;
    personal.setJanmaProfile({
      name: jNameInp.value.trim(),
      birthDate: jDateInp.value,
      birthTime: jTimeInp.value,
      placeName: jPlaceInp.value.trim() || 'भारत',
      lat: janmaLat,
      lng: janmaLng,
      nakshatraIndex: lastCalculatedKundli.nakshatraIndex,
      nakshatraName: lastCalculatedKundli.nakshatraName,
      pada: lastCalculatedKundli.pada,
      rashiIndex: lastCalculatedKundli.rashiIndex,
      rashiName: lastCalculatedKundli.rashiName
    });
    showToast(`जन्म राशि (${lastCalculatedKundli.rashiName}) व नक्षत्र (${lastCalculatedKundli.nakshatraName}) सेव हुए!`);
    renderTools(container, { openDayModal, navigate });
    refreshIcons(container);
  });

  container.querySelector('#clearJanmaProfileBtn')?.addEventListener('click', () => {
    personal.clearJanmaProfile();
    showToast('जन्म प्रोफ़ाइल हटाई गई');
    renderTools(container, { openDayModal, navigate });
    refreshIcons(container);
  });

  // --- 4. Ashtakoota 36-Guna Kundli Milan ---
  const bNakSel = container.querySelector('#milanBrideNak');
  const bPadaSel = container.querySelector('#milanBridePada');
  const gNakSel = container.querySelector('#milanGroomNak');
  const gPadaSel = container.querySelector('#milanGroomPada');
  const milanOut = container.querySelector('#milanOutputBox');

  if (jp.enabled && bNakSel && bPadaSel) {
    bNakSel.value = String(jp.nakshatraIndex || 0);
    bPadaSel.value = String(jp.pada || 1);
  }
  if (gNakSel) gNakSel.value = '3'; // Rohini default

  function updateMilan() {
    if (!bNakSel || !milanOut) return;
    const res = calculateAshtakootaMilan(
      Number(bNakSel.value),
      Number(bPadaSel.value),
      Number(gNakSel.value),
      Number(gPadaSel.value)
    );

    const scoreColor = res.total >= 24 ? 'var(--success)' : res.total >= 18 ? 'var(--accent)' : 'var(--danger)';

    milanOut.innerHTML = `
      <div class="detail-kv stack-sm" style="gap:8px; border-left:4px solid ${scoreColor};">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <strong style="font-size:1.15rem; color:${scoreColor};">
            कुल गुण: ${formatDigits(res.total, d)} / ${formatDigits(36, d)}
          </strong>
          <span class="badge">${escapeHtml(res.verdict)}</span>
        </div>
        <div style="font-size:0.78rem; color:var(--text-secondary);">
          कन्या राशि: <strong>${escapeHtml(res.brideRashi)}</strong> • वर राशि: <strong>${escapeHtml(res.groomRashi)}</strong>
          ${res.nadiDosha ? ' • <span style="color:var(--danger); font-weight:700;">⚠ नाड़ी दोष</span>' : ''}
          ${res.bhakootDosha ? ' • <span style="color:var(--danger); font-weight:700;">⚠ भकूट दोष</span>' : ''}
        </div>
        <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; font-size:0.76rem;">
          ${res.kootas
            .map(
              (k) =>
                `<div style="background:var(--bg-surface); padding:5px 6px; border-radius:8px; text-align:center; border:1px solid var(--border-subtle);">
                   <div style="color:var(--text-muted);">${escapeHtml(k.name)}</div>
                   <strong>${formatDigits(k.score, d)}/${formatDigits(k.max, d)}</strong>
                 </div>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  [bNakSel, bPadaSel, gNakSel, gPadaSel].forEach((el) => el?.addEventListener('change', updateMilan));
  updateMilan();

  // --- 5. Live Puja Sankalpa Generator ---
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

  // --- 6. 700-Shloka Bhagavad Gita Explorer ---
  const gitaChSel = container.querySelector('#gitaChapterSelect');
  const gitaVerSel = container.querySelector('#gitaVerseSelect');
  const gitaDisplayBox = container.querySelector('#gitaVerseDisplayBox');
  let activeGitaBundle = null;
  let activeShlokaObj = null;

  loadOfflineGitaBundle().then((bundle) => {
    activeGitaBundle = bundle;
    if (!gitaChSel || !gitaVerSel) return;

    gitaChSel.innerHTML = bundle.chapterCounts
      .map(
        (cnt, idx) =>
          `<option value="${idx + 1}" ${idx === 1 ? 'selected' : ''}>अध्याय ${formatDigits(idx + 1, d)}: ${escapeHtml(bundle.chapterNamesHi?.[idx] || '')}</option>`
      )
      .join('');

    const populateVerses = (chNum, defaultVerse = 1) => {
      const total = bundle.chapterCounts[chNum - 1] || 20;
      gitaVerSel.innerHTML = Array.from({ length: total }, (_, i) => i + 1)
        .map(
          (v) =>
            `<option value="${v}" ${v === defaultVerse ? 'selected' : ''}>श्लोक ${formatDigits(v, d)}</option>`
        )
        .join('');
    };

    const loadSelectedVerse = async () => {
      const ch = Number(gitaChSel.value) || 2;
      const sl = Number(gitaVerSel.value) || 47;
      gitaDisplayBox.textContent = 'श्लोक लोड हो रहा है...';
      const data = await fetchGitaVerse(ch, sl);
      activeShlokaObj = data;
      if (!data) {
        gitaDisplayBox.textContent = 'श्लोक उपलब्ध नहीं है।';
        return;
      }
      gitaDisplayBox.innerHTML = `
        <div style="font-weight:700; color:var(--accent); margin-bottom:8px; white-space:pre-line;">${escapeHtml(data.slok)}</div>
        <div style="font-size:0.88rem; color:var(--text-secondary);"><strong>भावार्थ:</strong> ${escapeHtml(data.hindi)}</div>
      `;
    };

    populateVerses(2, 47);
    loadSelectedVerse();

    gitaChSel.addEventListener('change', () => {
      populateVerses(Number(gitaChSel.value), 1);
      loadSelectedVerse();
    });

    gitaVerSel.addEventListener('change', loadSelectedVerse);

    container.querySelector('#gitaPrevVerseBtn')?.addEventListener('click', () => {
      const cur = Number(gitaVerSel.value) || 1;
      if (cur > 1) {
        gitaVerSel.value = String(cur - 1);
        loadSelectedVerse();
      }
    });

    container.querySelector('#gitaNextVerseBtn')?.addEventListener('click', () => {
      const ch = Number(gitaChSel.value) || 2;
      const maxV = activeGitaBundle?.chapterCounts?.[ch - 1] || 20;
      const cur = Number(gitaVerSel.value) || 1;
      if (cur < maxV) {
        gitaVerSel.value = String(cur + 1);
        loadSelectedVerse();
      }
    });
  });

  const gitaListenBtn = container.querySelector('#gitaExplorerListenBtn');
  gitaListenBtn?.addEventListener('click', () => {
    if (!activeShlokaObj) return;
    const started = speakCustomText(`${activeShlokaObj.slok}। भावार्थ: ${activeShlokaObj.hindi}`, {
      onEnd: () => {
        gitaListenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
        refreshIcons(gitaListenBtn);
      }
    });
    if (started) {
      gitaListenBtn.innerHTML = '<i data-lucide="square"></i> रोकें';
      refreshIcons(gitaListenBtn);
    } else {
      gitaListenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
      refreshIcons(gitaListenBtn);
    }
  });

  container.querySelector('#gitaExplorerCopyBtn')?.addEventListener('click', async () => {
    if (!activeShlokaObj) return;
    try {
      await navigator.clipboard.writeText(
        `श्रीमद्भगवद्गीता (अध्याय ${activeShlokaObj.chapter}, श्लोक ${activeShlokaObj.verse})\n\n${activeShlokaObj.slok}\n\nभावार्थ: ${activeShlokaObj.hindi}`
      );
      showToast('श्लोक कॉपी किया गया');
    } catch {
      showToast('कॉपी करने में त्रुटि');
    }
  });

  // --- 7. Offline Vrat Katha, Aarti & Chalisa Library ---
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

  // --- 8. Pilgrimage & 12 Jyotirlinga Directory ---
  const teerthListEl = container.querySelector('#teerthDirectoryList');
  fetch('./data/teerth.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((places) => {
      if (!teerthListEl || !Array.isArray(places)) return;
      teerthListEl.innerHTML = places
        .map(
          (p, idx) => `
          <button type="button" class="festival-item" style="border-left-color:var(--accent); padding:10px 12px;" data-teerth-idx="${idx}">
            <div class="festival-info">
              <div class="festival-title" style="font-size:0.92rem;">${escapeHtml(p.nameHi)}</div>
              <div class="festival-meta">${escapeHtml(p.state)} • ${escapeHtml(p.note)}</div>
            </div>
            <span class="badge badge-accent">${escapeHtml(p.category)}</span>
          </button>
        `
        )
        .join('');

      teerthListEl.querySelectorAll('[data-teerth-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = places[Number(btn.dataset.teerthIdx)];
          if (!p) return;
          store.setLocation({
            id: `teerth_${p.id}`,
            name: p.nameHi,
            nameEn: p.state,
            lat: p.lat,
            lng: p.lng
          });
          showToast(`${p.nameHi} का पंचांग समय सक्रिय!`);
          navigate('today');
        });
      });
    })
    .catch(() => {});

  // --- 9. Family Tithi List & Form ---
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

  // --- 10. Tithi Age & Interval Calculator ---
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

  // --- 11. Converter: Gregorian -> Hindu ---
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

  // --- 12. Converter: Hindu -> Gregorian ---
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

  // --- 13. Widget Builder Link ---
  container.querySelector('#openWidgetBuilderBtn')?.addEventListener('click', () => navigate('widget'));

  // --- 14. Annual Year Map + 60-Year Samvatsara Details ---
  const mapEl = container.querySelector('#toolsYearMap');
  const samvatsaraSlot = container.querySelector('#samvatsaraBannerSlot');

  let samvatsaraCycleData = null;
  fetch('./data/samvatsara.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      samvatsaraCycleData = data;
      renderYearMap(selectedYear);
    })
    .catch(() => {});

  function renderYearMap(yearStr) {
    const info = getSamvatsaraInfo(yearStr);
    const cycleMeta = samvatsaraCycleData?.cycle?.find((c) => c.num === info.num);

    if (samvatsaraSlot && info.nameHi) {
      samvatsaraSlot.innerHTML = `
        <div class="detail-kv" style="border-left:4px solid var(--accent); margin-bottom:6px;">
          <div class="detail-kv-label">विक्रम संवत ${escapeHtml(formatDigits(yearStr, d))} • ६० संवत्सर चक्र (क्रम ${formatDigits(info.num, d)}/६०)</div>
          <div class="detail-kv-val" style="color:var(--accent);">
            ${escapeHtml(info.nameHi)} संवत्सर ${cycleMeta ? `• अधिपति: ${escapeHtml(cycleMeta.deity)} • फल: ${escapeHtml(cycleMeta.trait)}` : ''}
          </div>
        </div>
      `;
    }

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