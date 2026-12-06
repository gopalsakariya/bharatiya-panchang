import { UI_STRINGS } from './config.js';
import { store } from './store.js';
import { personal, FAMILY_EVENT_TYPES } from './personal.js';
import { getDayAstronomy, formatTimeIST, formatRange } from './astronomy.js';
import { getPersonalDailyScore } from './jyotish.js';
import { getOnThisDayEvents } from './apiExtras.js';
import { openPosterEditor } from './shareCard.js';
import { getMatchingKathasForRow, openKathaReader } from './kathas.js';
import { speakDayPanchang, stopSpeaking, isSpeaking } from './voice.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianFullHi,
  daysBetweenISO,
  buildGoogleCalUrl,
  downloadICS,
  shareDayDetails,
  showToast,
  refreshIcons
} from './utils.js';

import { renderToday } from './views/today.js';
import { renderCalendar } from './views/calendar.js';
import { renderFestivals } from './views/festivals.js';
import { renderTools } from './views/tools.js';
import { renderSettings } from './views/settings.js';
import { renderPoster } from './views/poster.js';
import { renderWidget } from './views/widget.js';

const VIEW_MAP = {
  today: renderToday,
  calendar: renderCalendar,
  festivals: renderFestivals,
  tools: renderTools,
  settings: renderSettings,
  poster: renderPoster,
  widget: renderWidget
};

let activeRouteId = 'calendar';
let currentModalRow = null;

export function parseHashRoute() {
  const hash = window.location.hash || '#/calendar';
  const cleaned = hash.replace(/^#\/?/, '');
  const [rawRoute, queryString = ''] = cleaned.split('?');
  const route = VIEW_MAP[rawRoute] ? rawRoute : 'calendar';
  const params = new URLSearchParams(queryString);
  return { route, params };
}

export function navigate(routeId, queryString = '') {
  const target = VIEW_MAP[routeId] ? routeId : 'calendar';
  const nextHash = queryString ? `#/${target}?${queryString}` : `#/${target}`;
  if (window.location.hash === nextHash) {
    renderCurrentRoute();
  } else {
    window.location.hash = nextHash;
  }
}

export function applyLanguageLabels() {
  const pack = UI_STRINGS[store.lang] || UI_STRINGS.hi;
  const brandEl = document.getElementById('sidebarBrandTitle');
  if (brandEl) brandEl.textContent = pack.brand;

  document.querySelectorAll('[data-nav-label]').forEach((el) => {
    const key = el.dataset.navLabel;
    if (pack.nav[key]) el.textContent = pack.nav[key];
  });
}

export function renderCurrentRoute() {
  const { route, params } = parseHashRoute();
  activeRouteId = route;
  const targetDate = params.get('date') || '';

  document.body.classList.toggle('is-poster-page', activeRouteId === 'poster');
  document.body.classList.toggle('is-widget-page', activeRouteId === 'widget' && params.get('embed') === '1');
  applyLanguageLabels();

  const main = document.getElementById('appMain');
  if (!main) return;

  document.querySelectorAll('[data-route]').forEach((el) => {
    const isActive = el.dataset.route === activeRouteId;
    el.classList.toggle('active', isActive);
    if (isActive) {
      el.setAttribute('aria-current', 'page');
    } else {
      el.removeAttribute('aria-current');
    }
  });

  const titleEl = document.getElementById('topBarTitle');
  const subEl = document.getElementById('topBarSubtitle');

  const d = store.useDevanagariDigits;
  const targetRow = targetDate ? store.byDate.get(targetDate) : null;
  const todayRow = store.getTodayRow();
  const displayRow = (activeRouteId === 'today' || activeRouteId === 'poster') && targetRow ? targetRow : todayRow;

  if (displayRow) {
    if (titleEl) {
      titleEl.textContent = `${displayRow.monthHi} • तिथि ${formatDigits(displayRow.tithi, d)}`;
    }
    if (subEl) {
      subEl.textContent = `विक्रम संवत ${formatDigits(displayRow.vikramYear, d)} • कलियुग वर्ष ${formatDigits(displayRow.kaliYuga, d)}`;
    }
  }

  const doRender = () => {
    if (store.status === 'error' && store.rows.length === 0) {
      main.innerHTML = `
        <div class="empty-state">
          <i data-lucide="wifi-off"></i>
          <h2 style="margin-bottom:6px;">डेटा लोड नहीं हो सका</h2>
          <p style="margin-bottom:16px;">इंटरनेट कनेक्शन जांचें और पुनः प्रयास करें। (${escapeHtml(store.errorMessage)})</p>
          <button type="button" class="btn btn-primary" id="retrySyncBtn">
            <i data-lucide="refresh-cw"></i> पुनः प्रयास करें
          </button>
        </div>
      `;
      main.querySelector('#retrySyncBtn')?.addEventListener('click', () => {
        showToast('डेटा सिंक किया जा रहा है...');
        store.syncFromNetwork(false);
      });
      refreshIcons(main);
      return;
    }

    if (store.rows.length === 0) return;

    const renderer = VIEW_MAP[activeRouteId];
    renderer(main, { openDayModal, openFestivalModal, navigate, targetDate, params });
    refreshIcons(main);
  };

  if (document.startViewTransition) {
    document.startViewTransition(() => doRender());
  } else {
    doRender();
  }
}

function getEkadashiParanaInfo(row, astro, useDev) {
  const isEkadashi =
    String(row.tithi || '').split(',').map((t) => t.trim()).includes('11') ||
    /एकादशी|ekadashi/i.test(row.combinedNotes || '');
  if (!isEkadashi) return '';

  const paranaStart = astro.tomorrowSunrise;
  const paranaEnd = new Date(paranaStart.getTime() + 2.5 * 3600000);
  return `अगले प्रातः ${formatRange(paranaStart, paranaEnd, useDev)} (द्वादशी पारण)`;
}

/**
 * Dedicated Festival & Holiday Information Popup
 * Shows full event details + ONLY that month's festival/holiday list
 */
export function openFestivalModal(row) {
  if (!row) return;
  const dialog = document.getElementById('festivalModal');
  if (!dialog) {
    openDayModal(row);
    return;
  }

  const d = store.useDevanagariDigits;
  const badgesEl = document.getElementById('festModalBadges');
  const titleEl = document.getElementById('festModalTitle');
  const subEl = document.getElementById('festModalSub');
  const bodyEl = document.getElementById('festModalBody');
  const actionsEl = document.getElementById('festModalActions');
  const dayBtn = document.getElementById('festModalDayBtn');

  const astro = getDayAstronomy(row.isoDate, store.location.lat, store.location.lng);
  const familyMatches = personal.getFamilyEventsForRow(row);
  const vratDone = personal.isVratDone(row.isoDate);
  const diff = daysBetweenISO(store.todayISO, row.isoDate);
  const paranaText = getEkadashiParanaInfo(row, astro, d);

  let statusBadge = '';
  if (row.isPast) statusBadge = '<span class="badge badge-past">बीत चुका ✓</span>';
  else if (diff === 0) statusBadge = '<span class="badge badge-accent">आज ही</span>';
  else if (diff === 1) statusBadge = '<span class="badge badge-festival">कल</span>';
  else if (diff > 1) statusBadge = `<span class="badge badge-accent">${formatDigits(diff, d)} दिन शेष</span>`;

  const holidayBadgePills = Array.isArray(row.holidayBadges)
    ? row.holidayBadges.map((b) => `<span class="badge badge-accent">${escapeHtml(b)}</span>`).join('')
    : '';

  badgesEl.innerHTML = `
    <span class="badge badge-festival"><i data-lucide="sparkles"></i> पर्व एवं अवकाश विवरण</span>
    ${holidayBadgePills}
    ${statusBadge}
    ${astro.isPanchak ? `<span class="badge badge-bad">⚠ ${escapeHtml(astro.panchakName)}</span>` : ''}
    ${astro.isBhadra ? '<span class="badge badge-bad">⚠ भद्रा</span>' : ''}
    ${vratDone ? '<span class="badge badge-good">व्रत पूर्ण ✓</span>' : ''}
  `;

  titleEl.textContent = row.noteItems?.[0] || row.combinedNotes || `${row.monthHi} • तिथि ${formatDigits(row.tithi, d)}`;
  subEl.textContent = `${row.monthHi} • तिथि ${formatDigits(row.tithi, d)} | विक्रम संवत ${formatDigits(row.vikramYear, d)} • कलियुग वर्ष ${formatDigits(row.kaliYuga, d)}`;

  if (dayBtn) {
    dayBtn.onclick = () => {
      dialog.close();
      openDayModal(row);
    };
  }

  const allEventsListHtml = row.hasFestival
    ? `<div class="dialog-notes-box">
         <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
           <span style="font-weight:700; color:var(--festival);">इस तिथि के सभी पर्व, अवकाश एवं विवरण</span>
           <span id="festModalKathaSlot"></span>
         </div>
         <ul>${row.noteItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
       </div>`
    : '';

  const monthObj = store.getMonth(row.monthIndex);
  const monthFestivals = monthObj ? monthObj.rows.filter((r) => r.hasFestival) : [];

  const monthListHtml = monthFestivals.length
    ? monthFestivals
        .map((occ) => {
          const isCurrent = occ.id === row.id;
          const occDiff = daysBetweenISO(store.todayISO, occ.isoDate);
          let occBadge = '';
          if (isCurrent) occBadge = '<span class="badge badge-accent">चयनित</span>';
          else if (occ.isPast) occBadge = '<span class="badge badge-past">बीत चुका ✓</span>';
          else if (occDiff === 0) occBadge = '<span class="badge badge-accent">आज</span>';
          else if (occDiff === 1) occBadge = '<span class="badge badge-festival">कल</span>';
          else if (occDiff > 1) occBadge = `<span class="badge">${formatDigits(occDiff, d)} दिन</span>`;

          return `
            <button
              type="button"
              class="festival-item ${occ.isPast && !isCurrent ? 'is-past' : ''}"
              style="padding:10px 12px; ${isCurrent ? 'border-color:var(--accent); background:var(--accent-soft);' : ''}"
              data-occ-row-id="${occ.id}"
            >
              <div class="festival-info">
                <div class="festival-title" style="font-size:0.92rem;">
                  ${escapeHtml(occ.combinedNotes)}
                </div>
                <div class="festival-meta">
                  तिथि ${escapeHtml(formatDigits(occ.tithi, d))} • ${escapeHtml(formatGregorianFullHi(occ.isoDate, occ.weekday, d))}
                </div>
              </div>
              <div>${occBadge}</div>
            </button>
          `;
        })
        .join('')
    : `<div class="detail-kv" style="text-align:center; color:var(--text-secondary);">इस माह में अन्य कोई पर्व दर्ज नहीं है।</div>`;

  bodyEl.innerHTML = `
    ${allEventsListHtml}

    ${
      paranaText
        ? `<div class="detail-kv" style="border-left:4px solid var(--success);">
             <div class="detail-kv-label">एकादशी पारण समय (व्रत खोलने का मुहूर्त)</div>
             <div class="detail-kv-val" style="color:var(--success);">${escapeHtml(paranaText)}</div>
           </div>`
        : ''
    }

    <div class="detail-kv-grid">
      <div class="detail-kv">
        <div class="detail-kv-label">अंग्रेजी दिनांक व वार</div>
        <div class="detail-kv-val">${escapeHtml(formatGregorianFullHi(row.isoDate, row.weekday, d))}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">नक्षत्र एवं नित्य योग</div>
        <div class="detail-kv-val">${escapeHtml(astro.nakshatra.nameHi)} (पद ${escapeHtml(formatDigits(astro.nakshatra.pada, d))}) • ${escapeHtml(astro.yoga.nameHi)}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">करण एवं चंद्र राशि</div>
        <div class="detail-kv-val">${escapeHtml(astro.karana.nameHi)} • ${astro.chandraRashi.emoji} ${escapeHtml(astro.chandraRashi.nameHi)}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">सूर्योदय / सूर्यास्त (${escapeHtml(store.location.name)})</div>
        <div class="detail-kv-val">${escapeHtml(formatTimeIST(astro.sunrise, d))} • ${escapeHtml(formatTimeIST(astro.sunset, d))}</div>
      </div>
    </div>

    <div class="stack-sm" style="gap:8px; margin-top:4px;">
      <div style="display:flex; align-items:center; justify-content:space-between;">
        <span style="font-size:0.84rem; font-weight:700; color:var(--accent);">${escapeHtml(row.monthHi)} माह के पर्व एवं अवकाश (${formatDigits(monthFestivals.length, d)})</span>
      </div>
      <div class="festival-list" style="max-height:220px; overflow-y:auto;">
        ${monthListHtml}
      </div>
    </div>
  `;

  actionsEl.innerHTML = `
    <button type="button" class="btn btn-primary" id="festPosterBtn">
      <i data-lucide="image"></i> WhatsApp पोस्टर
    </button>
    <button type="button" class="btn btn-soft" id="festFullReportBtn">
      <i data-lucide="maximize-2"></i> पूर्ण तिथि रिपोर्ट
    </button>
    <button type="button" class="btn ${vratDone ? 'btn-primary' : ''}" id="festVratBtn">
      <i data-lucide="${vratDone ? 'check-circle-2' : 'circle'}"></i> ${vratDone ? 'व्रत पूर्ण ✓' : 'व्रत मार्क'}
    </button>
    <a href="${buildGoogleCalUrl(row)}" target="_blank" rel="noopener noreferrer" class="btn">
      <i data-lucide="calendar-plus"></i> Google Cal
    </a>
    <button type="button" class="btn" id="festIcsBtn">
      <i data-lucide="download"></i> .ICS सेव
    </button>
    <button type="button" class="btn" id="festShareBtn">
      <i data-lucide="share-2"></i> शेयर
    </button>
  `;

  getMatchingKathasForRow(row).then((kathas) => {
    const slot = bodyEl.querySelector('#festModalKathaSlot');
    if (slot && kathas.length > 0) {
      slot.innerHTML = `<button type="button" class="btn btn-sm btn-primary" style="padding:3px 10px; font-size:0.75rem;" id="openFestKathaBtn">📖 व्रत कथा पढ़ें</button>`;
      slot.querySelector('#openFestKathaBtn')?.addEventListener('click', () => {
        openKathaReader(kathas[0]);
      });
    }
  });

  bodyEl.querySelectorAll('[data-occ-row-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetOcc = store.rows[Number(btn.dataset.occRowId)];
      if (targetOcc) openFestivalModal(targetOcc);
    });
  });

  actionsEl.querySelector('#festPosterBtn')?.addEventListener('click', () => {
    dialog.close();
    openPosterEditor(row, {
      theme: store.theme,
      location: store.location,
      useDev: store.useDevanagariDigits,
      familyEvents: familyMatches,
      focusFestival: true
    });
  });

  actionsEl.querySelector('#festFullReportBtn')?.addEventListener('click', () => {
    dialog.close();
    navigate('today', `date=${encodeURIComponent(row.isoDate)}`);
  });

  actionsEl.querySelector('#festVratBtn')?.addEventListener('click', () => {
    const done = personal.toggleVrat(row.isoDate);
    showToast(done ? 'व्रत रिकॉर्ड में जोड़ा गया' : 'व्रत रिकॉर्ड से हटाया गया');
    openFestivalModal(row);
    renderCurrentRoute();
  });

  actionsEl.querySelector('#festIcsBtn')?.addEventListener('click', () => {
    downloadICS(row);
    showToast('कैलेंडर (.ics) फाइल डाउनलोड हुई');
  });

  actionsEl.querySelector('#festShareBtn')?.addEventListener('click', () => {
    shareDayDetails(row);
  });

  refreshIcons(dialog);
  if (!dialog.open) dialog.showModal();
}

/**
 * Shared native <dialog> bottom sheet / modal for any date row
 */
export function openDayModal(row) {
  if (!row) return;
  currentModalRow = row;

  const dialog = document.getElementById('dayModal');
  const monthBadge = document.getElementById('modalMonthBadge');
  const title = document.getElementById('modalHeaderTitle');
  const samvatLine = document.getElementById('modalSamvatLine');
  const sub = document.getElementById('modalHeaderSub');
  const body = document.getElementById('modalBody');
  const actions = document.getElementById('modalActions');
  const fullViewBtn = document.getElementById('modalFullViewBtn');
  if (!dialog) return;

  const d = store.useDevanagariDigits;
  const bookmarked = store.isBookmarked(row.isoDate);
  const vratDone = personal.isVratDone(row.isoDate);
  const existingNote = personal.getNote(row.isoDate);
  const familyMatches = personal.getFamilyEventsForRow(row);
  const astro = getDayAstronomy(row.isoDate, store.location.lat, store.location.lng);
  const paranaText = getEkadashiParanaInfo(row, astro, d);

  const jp = personal.janmaProfile;
  const personalScore = jp.enabled
    ? getPersonalDailyScore(jp.nakshatraIndex, jp.rashiIndex, astro.nakshatra.index - 1, astro.chandraRashi.index - 1)
    : null;

  monthBadge.textContent = row.monthHi;
  title.textContent = `${row.monthHi} • तिथि ${formatDigits(row.tithi, d)}`;
  if (samvatLine) {
    samvatLine.textContent = `विक्रम संवत ${formatDigits(row.vikramYear, d)} • कलियुग वर्ष ${formatDigits(row.kaliYuga, d)}`;
  }
  sub.textContent = formatGregorianFullHi(row.isoDate, row.weekday, d);

  if (fullViewBtn) {
    fullViewBtn.onclick = () => {
      stopSpeaking();
      dialog.close();
      navigate('today', `date=${encodeURIComponent(row.isoDate)}`);
    };
  }

  const holidayBadgePills = Array.isArray(row.holidayBadges)
    ? row.holidayBadges.map((b) => `<span class="badge badge-accent">${escapeHtml(b)}</span>`).join('')
    : '';

  const alertsHtml =
    astro.isPanchak || astro.isBhadra || astro.sankrantiName || holidayBadgePills
      ? `<div style="display:flex; gap:6px; flex-wrap:wrap;">
           ${holidayBadgePills}
           ${astro.sankrantiName ? `<span class="badge badge-accent">☀ ${escapeHtml(astro.sankrantiName)}</span>` : ''}
           ${astro.isPanchak ? `<span class="badge badge-bad">⚠ ${escapeHtml(astro.panchakName)}</span>` : ''}
           ${astro.isBhadra ? '<span class="badge badge-bad">⚠ भद्रा (विष्टि करण)</span>' : ''}
         </div>`
      : '';

  const personalScoreHtml = personalScore
    ? `<div class="detail-kv" style="border-left:4px solid ${personalScore.isOverallFavorable ? 'var(--success)' : 'var(--warning)'};">
         <div class="detail-kv-label">आपका व्यक्तिगत ताराबल व चंद्रबल (${escapeHtml(jp.nakshatraName)} / ${escapeHtml(jp.rashiName)})</div>
         <div class="detail-kv-val" style="font-size:0.9rem;">
           ${escapeHtml(personalScore.taraName)} (${personalScore.taraAuspicious ? 'अनुकूल' : 'सावधानी'}) • चंद्र ${formatDigits(personalScore.chandraHouse, d)}वाँ भाव (${personalScore.chandraAuspicious ? 'शुभ' : 'मध्यम'})
         </div>
       </div>`
    : '';

  const notesHtml = row.hasFestival
    ? `<div class="dialog-notes-box">
         <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
           <span style="font-weight:700; color:var(--festival);">पर्व / अवकाश / विशेष विवरण</span>
           <div style="display:flex; gap:6px; align-items:center;">
             <span id="dayModalKathaSlot"></span>
             <button type="button" class="btn btn-sm btn-soft" id="modalOpenFestPopupBtn" style="padding:3px 10px; font-size:0.75rem;">
               ${escapeHtml(row.monthHi)} माह के पर्व →
             </button>
           </div>
         </div>
         <ul>${row.noteItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
       </div>`
    : `<div class="detail-kv" style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
         <span style="color:var(--text-secondary);">इस दिन कोई विशेष पर्व दर्ज नहीं है</span>
         <span id="dayModalKathaSlot"></span>
       </div>`;

  const familyHtml = familyMatches.length
    ? `<div class="dialog-family-box">
         <div style="font-weight:700; margin-bottom:6px; color:var(--secondary);">परिवार तिथि (वार्षिक)</div>
         ${familyMatches
           .map((ev) => {
             const meta = FAMILY_EVENT_TYPES[ev.type] || FAMILY_EVENT_TYPES.other;
             return `<div style="font-size:0.9rem; font-weight:600;">• ${escapeHtml(ev.title)} <span style="color:var(--text-secondary); font-weight:500;">(${escapeHtml(meta.label)})</span></div>`;
           })
           .join('')}
       </div>`
    : '';

  body.innerHTML = `
    ${alertsHtml}
    ${personalScoreHtml}

    ${
      paranaText
        ? `<div class="detail-kv" style="border-left:4px solid var(--success);">
             <div class="detail-kv-label">एकादशी पारण समय</div>
             <div class="detail-kv-val" style="color:var(--success);">${escapeHtml(paranaText)}</div>
           </div>`
        : ''
    }

    <div class="detail-kv-grid">
      <div class="detail-kv">
        <div class="detail-kv-label">नक्षत्र एवं नित्य योग</div>
        <div class="detail-kv-val">${escapeHtml(astro.nakshatra.nameHi)} (पद ${escapeHtml(formatDigits(astro.nakshatra.pada, d))}) • ${escapeHtml(astro.yoga.nameHi)}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">करण एवं चंद्र राशि</div>
        <div class="detail-kv-val">${escapeHtml(astro.karana.nameHi)} • ${astro.chandraRashi.emoji} ${escapeHtml(astro.chandraRashi.nameHi)}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">ब्रह्म मुहूर्त / सूर्योदय</div>
        <div class="detail-kv-val" style="font-size:0.86rem;">${escapeHtml(formatRange(astro.brahmaMuhurta.start, astro.brahmaMuhurta.end, d))} / ${escapeHtml(formatTimeIST(astro.sunrise, d))}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">दिशा शूल (यात्रा विचार)</div>
        <div class="detail-kv-val" style="font-size:0.86rem;">${escapeHtml(astro.dishaShool.dir)}</div>
      </div>
    </div>

    ${notesHtml}
    ${familyHtml}

    <!-- Asynchronous Wikimedia "On This Day in History" Slot -->
    <div id="dayModalHistorySlot"></div>

    <!-- Personal Note Editor -->
    <div class="detail-kv stack-sm" style="gap:8px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span class="detail-kv-label">मेरा निजी नोट (सिर्फ इस डिवाइस में)</span>
        <button type="button" class="btn btn-sm ${vratDone ? 'btn-primary' : ''}" id="modalVratBtn" style="padding:4px 10px; font-size:0.76rem;">
          <i data-lucide="${vratDone ? 'check-circle-2' : 'circle'}"></i> ${vratDone ? 'व्रत पूर्ण ✓' : 'व्रत मार्क करें'}
        </button>
      </div>
      <textarea id="modalPersonalNoteInput" class="textarea-input" placeholder="इस दिन के लिए अपना रिमाइंडर या नोट लिखें...">${escapeHtml(existingNote)}</textarea>
      <div style="display:flex; justify-content:flex-end;">
        <button type="button" class="btn btn-sm btn-soft" id="modalSaveNoteBtn">
          <i data-lucide="save"></i> नोट सेव करें
        </button>
      </div>
    </div>
  `;

  actions.innerHTML = `
    <button type="button" class="btn btn-primary" id="modalCardBtn">
      <i data-lucide="image"></i> WhatsApp पोस्टर
    </button>
    <button type="button" class="btn" id="modalListenBtn">
      <i data-lucide="volume-2"></i> सुनें
    </button>
    <a href="${buildGoogleCalUrl(row)}" target="_blank" rel="noopener noreferrer" class="btn">
      <i data-lucide="calendar-plus"></i> Google Cal
    </a>
    <button type="button" class="btn" id="modalIcsBtn">
      <i data-lucide="download"></i> .ICS सेव
    </button>
    <button type="button" class="btn ${bookmarked ? 'btn-soft' : ''}" id="modalBookmarkBtn">
      <i data-lucide="${bookmarked ? 'bookmark-check' : 'bookmark'}"></i> ${bookmarked ? 'सेव्ड' : 'बुकमार्क'}
    </button>
    <button type="button" class="btn" id="modalShareBtn">
      <i data-lucide="share-2"></i> टेक्स्ट शेयर
    </button>
  `;

  getMatchingKathasForRow(row).then((kathas) => {
    const slot = body.querySelector('#dayModalKathaSlot');
    if (slot && kathas.length > 0) {
      slot.innerHTML = `<button type="button" class="btn btn-sm btn-primary" style="padding:3px 10px; font-size:0.75rem;" id="openDayKathaBtn">📖 व्रत कथा पढ़ें</button>`;
      slot.querySelector('#openDayKathaBtn')?.addEventListener('click', () => {
        openKathaReader(kathas[0]);
      });
    }
  });

  getOnThisDayEvents(row.isoDate, 3).then((events) => {
    const slot = body.querySelector('#dayModalHistorySlot');
    if (!slot || events.length === 0) return;
    slot.innerHTML = `
      <div class="detail-kv stack-sm" style="gap:6px;">
        <span class="detail-kv-label">इतिहास में आज (On This Day)</span>
        ${events
          .map(
            (ev) =>
              `<div style="font-size:0.82rem; color:var(--text-secondary);"><strong>${escapeHtml(formatDigits(ev.year, d))}:</strong> ${escapeHtml(ev.text)}</div>`
          )
          .join('')}
      </div>
    `;
  });

  body.querySelector('#modalOpenFestPopupBtn')?.addEventListener('click', () => {
    dialog.close();
    openFestivalModal(row);
  });

  body.querySelector('#modalSaveNoteBtn')?.addEventListener('click', () => {
    const val = body.querySelector('#modalPersonalNoteInput').value;
    personal.setNote(row.isoDate, val);
    showToast(val.trim() ? 'निजी नोट सेव किया गया' : 'नोट हटाया गया');
    renderCurrentRoute();
  });

  body.querySelector('#modalVratBtn')?.addEventListener('click', () => {
    const done = personal.toggleVrat(row.isoDate);
    showToast(done ? 'व्रत रिकॉर्ड में जोड़ा गया' : 'व्रत रिकॉर्ड से हटाया गया');
    openDayModal(row);
    renderCurrentRoute();
  });

  actions.querySelector('#modalCardBtn')?.addEventListener('click', () => {
    dialog.close();
    openPosterEditor(row, {
      theme: store.theme,
      location: store.location,
      useDev: store.useDevanagariDigits,
      familyEvents: familyMatches
    });
  });

  const listenBtn = actions.querySelector('#modalListenBtn');
  listenBtn?.addEventListener('click', () => {
    const started = speakDayPanchang(row, {
      astro,
      location: store.location,
      lang: store.lang,
      familyEvents: familyMatches,
      onEnd: () => {
        listenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
        refreshIcons(listenBtn);
      }
    });
    if (started) {
      listenBtn.innerHTML = '<i data-lucide="square"></i> रोकें';
      refreshIcons(listenBtn);
    }
  });

  actions.querySelector('#modalIcsBtn')?.addEventListener('click', () => {
    downloadICS(row);
    showToast('कैलेंडर (.ics) फाइल डाउनलोड हुई');
  });

  actions.querySelector('#modalBookmarkBtn')?.addEventListener('click', () => {
    const added = store.toggleBookmark(row.isoDate);
    showToast(added ? 'तारीख बुकमार्क की गई' : 'बुकमार्क हटाया गया');
    openDayModal(row);
    renderCurrentRoute();
  });

  actions.querySelector('#modalShareBtn')?.addEventListener('click', () => {
    shareDayDetails(row);
  });

  refreshIcons(dialog);
  if (!dialog.open) dialog.showModal();
}

export function initModalHandlers() {
  const dayDialog = document.getElementById('dayModal');
  const dayCloseBtn = document.getElementById('modalCloseBtn');
  if (dayDialog) {
    dayCloseBtn?.addEventListener('click', () => {
      if (isSpeaking()) stopSpeaking();
      dayDialog.close();
    });

    dayDialog.addEventListener('click', (e) => {
      if (e.target === dayDialog) {
        if (isSpeaking()) stopSpeaking();
        dayDialog.close();
      }
    });

    dayDialog.addEventListener('close', () => {
      if (isSpeaking()) stopSpeaking();
      currentModalRow = null;
    });
  }

  const festDialog = document.getElementById('festivalModal');
  const festCloseBtn = document.getElementById('festModalCloseBtn');
  if (festDialog) {
    festCloseBtn?.addEventListener('click', () => festDialog.close());
    festDialog.addEventListener('click', (e) => {
      if (e.target === festDialog) festDialog.close();
    });
  }
}

export function getActiveRoute() {
  return activeRouteId;
}

export function getCurrentModalRow() {
  return currentModalRow;
}