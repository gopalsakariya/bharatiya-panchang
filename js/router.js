import { UI_STRINGS } from './config.js';
import { store } from './store.js';
import { personal, FAMILY_EVENT_TYPES } from './personal.js';
import { getDayAstronomy, formatTimeIST, formatRange } from './astronomy.js';
import { shareOrDownloadPanchangCard } from './shareCard.js';
import { speakDayPanchang, stopSpeaking, isSpeaking } from './voice.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianFullHi,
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

const VIEW_MAP = {
  today: renderToday,
  calendar: renderCalendar,
  festivals: renderFestivals,
  tools: renderTools,
  settings: renderSettings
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

  applyLanguageLabels();

  const main = document.getElementById('appMain');
  if (!main) return;

  // Update active nav indicators
  document.querySelectorAll('[data-route]').forEach((el) => {
    const isActive = el.dataset.route === activeRouteId;
    el.classList.toggle('active', isActive);
    if (isActive) {
      el.setAttribute('aria-current', 'page');
    } else {
      el.removeAttribute('aria-current');
    }
  });

  // Update topbar title & subtitle
  const pack = UI_STRINGS[store.lang] || UI_STRINGS.hi;
  const titleEl = document.getElementById('topBarTitle');
  const subEl = document.getElementById('topBarSubtitle');

  const d = store.useDevanagariDigits;
  const targetRow = targetDate ? store.byDate.get(targetDate) : null;
  const headerRow = targetRow || store.getTodayRow();

  if (titleEl) {
    if (activeRouteId === 'today' && targetRow && targetRow.isoDate !== store.todayISO) {
      titleEl.textContent = `${targetRow.monthHi} • तिथि ${formatDigits(targetRow.tithi, d)}`;
    } else {
      titleEl.textContent = pack.nav[`${activeRouteId}Full`] || pack.brand;
    }
  }

  if (subEl && headerRow) {
    subEl.textContent = `विक्रम संवत ${formatDigits(headerRow.vikramYear, d)} • ${headerRow.monthHi} • ${store.location.name}`;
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
    renderer(main, { openDayModal, navigate, targetDate });
    refreshIcons(main);
  };

  if (document.startViewTransition) {
    document.startViewTransition(() => doRender());
  } else {
    doRender();
  }
}

/**
 * Enhanced Day Detail Popup / Bottom Sheet (with top "पूर्ण तिथि देखें" button,
 * Astronomy summary, Family Tithi, Personal Notes, Vrat toggle, Voice & WhatsApp Card)
 */
export function openDayModal(row) {
  if (!row) return;
  currentModalRow = row;

  const dialog = document.getElementById('dayModal');
  const monthBadge = document.getElementById('modalMonthBadge');
  const title = document.getElementById('modalHeaderTitle');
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

  monthBadge.textContent = row.monthHi;
  title.textContent = `तिथि ${formatDigits(row.tithi, d)}`;
  sub.textContent = formatGregorianFullHi(row.isoDate, row.weekday, d);

  if (fullViewBtn) {
    fullViewBtn.onclick = () => {
      stopSpeaking();
      dialog.close();
      navigate('today', `date=${encodeURIComponent(row.isoDate)}`);
    };
  }

  const notesHtml = row.hasFestival
    ? `<div class="dialog-notes-box">
         <div style="font-weight:700; margin-bottom:8px; color:var(--festival);">पर्व / विशेष विवरण</div>
         <ul>${row.noteItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
       </div>`
    : `<div class="detail-kv" style="text-align:center; color:var(--text-secondary);">इस दिन कोई विशेष पर्व दर्ज नहीं है</div>`;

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
    <div class="detail-kv-grid">
      <div class="detail-kv">
        <div class="detail-kv-label">विक्रम संवत / कलियुग</div>
        <div class="detail-kv-val">${escapeHtml(formatDigits(row.vikramYear, d))} • ${escapeHtml(formatDigits(row.kaliYuga, d))}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">ऋतु / चंद्रमा</div>
        <div class="detail-kv-val">${escapeHtml(row.ritu || '—')} • ${astro.moon.emoji} ${escapeHtml(formatDigits(astro.moon.illumination, d))}%</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">सूर्योदय / सूर्यास्त (${escapeHtml(store.location.name)})</div>
        <div class="detail-kv-val">${escapeHtml(formatTimeIST(astro.sunrise, d))} • ${escapeHtml(formatTimeIST(astro.sunset, d))}</div>
      </div>
      <div class="detail-kv">
        <div class="detail-kv-label">राहुकाल</div>
        <div class="detail-kv-val" style="color:var(--danger);">${escapeHtml(formatRange(astro.rahuKaal.start, astro.rahuKaal.end, d))}</div>
      </div>
    </div>

    ${notesHtml}
    ${familyHtml}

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
      <i data-lucide="image"></i> WhatsApp कार्ड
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
    shareOrDownloadPanchangCard(row, {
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
  const dialog = document.getElementById('dayModal');
  const closeBtn = document.getElementById('modalCloseBtn');
  if (!dialog) return;

  closeBtn?.addEventListener('click', () => {
    if (isSpeaking()) stopSpeaking();
    dialog.close();
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      if (isSpeaking()) stopSpeaking();
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    if (isSpeaking()) stopSpeaking();
    currentModalRow = null;
  });
}

export function getActiveRoute() {
  return activeRouteId;
}

export function getCurrentModalRow() {
  return currentModalRow;
}