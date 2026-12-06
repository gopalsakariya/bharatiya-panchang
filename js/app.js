import { store } from './store.js';
import { personal } from './personal.js';
import { matchesFuzzyQuery } from './voice.js';
import { navigate, renderCurrentRoute, openDayModal, openFestivalModal, initModalHandlers, applyLanguageLabels } from './router.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianShort,
  getMsUntilNextHinduDay,
  showToast,
  refreshIcons
} from './utils.js';

let deferredInstallPrompt = null;

function updateSyncBadge() {
  const chip = document.getElementById('syncStatusChip');
  const sidebarSamvat = document.getElementById('sidebarSamvat');
  const todayRow = store.getTodayRow();

  if (sidebarSamvat && todayRow) {
    sidebarSamvat.textContent = `विक्रम संवत ${formatDigits(todayRow.vikramYear, store.useDevanagariDigits)}`;
  }

  if (!chip) return;
  const textEl = chip.querySelector('.status-text');
  chip.classList.remove('is-live', 'is-offline', 'is-error');

  if (store.status === 'live') {
    chip.classList.add('is-live');
    textEl.textContent = 'लाइव सिंक (ऑफलाइन तैयार)';
  } else if (store.status === 'backup') {
    chip.classList.add('is-live');
    textEl.textContent = 'स्टैटिक बैकअप सक्रिय';
  } else if (store.status === 'cached' || store.status === 'offline') {
    chip.classList.add('is-offline');
    textEl.textContent = navigator.onLine ? 'कैश लोडेड • सिंक जारी...' : 'ऑफलाइन मोड (कैश)';
  } else if (store.status === 'error') {
    chip.classList.add('is-error');
    textEl.textContent = 'नेटवर्क त्रुटि';
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker registration skipped:', err);
    });
  });
}

function setupPwaInstall() {
  const installBtn = document.getElementById('installPwaBtn');

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn?.classList.remove('hidden');
    window.dispatchEvent(new CustomEvent('pwa-install-available'));
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installBtn?.classList.add('hidden');
    showToast('भारतीय पंचांग ऐप इंस्टॉल हो गया!');
  });

  installBtn?.addEventListener('click', triggerPwaInstall);
}

export async function triggerPwaInstall() {
  if (!deferredInstallPrompt) return false;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.getElementById('installPwaBtn')?.classList.add('hidden');
  return outcome === 'accepted';
}

export function canInstallPwa() {
  return Boolean(deferredInstallPrompt);
}

/**
 * Automatically advance Panchang date at 4:15 AM local time
 */
function scheduleHinduDayRollover() {
  const ms = getMsUntilNextHinduDay();
  setTimeout(() => {
    const changed = store.refreshTodayBoundary(true);
    if (changed) {
      store.jumpToDate(store.todayISO, true);
      showToast('प्रातः ४:१५ — नया हिन्दू पंचांग दिवस प्रारंभ');
    }
    scheduleHinduDayRollover();
  }, ms);
}

/**
 * Handle Android Web Share Target (when user shares a date or festival text from WhatsApp/Chrome)
 */
function handleIncomingWebShare() {
  const searchParams = new URLSearchParams(window.location.search);
  const shared = [
    searchParams.get('shared_title'),
    searchParams.get('shared_text'),
    searchParams.get('shared_url')
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (!shared) return;

  // Clean URL query params
  window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash || '#/calendar'}`);

  const isoMatch = shared.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    const row = store.byDate.get(isoMatch[1]);
    if (row) {
      store.setSelectedMonth(row.monthIndex);
      navigate('today', `date=${encodeURIComponent(row.isoDate)}`);
      return;
    }
  }

  const festMatch = store.festivals.find((r) => matchesFuzzyQuery(r, shared));
  if (festMatch) {
    openFestivalModal(festMatch);
  }
}

/**
 * Check & fire daily morning notification when scheduled time has arrived
 */
function checkDailyNotification() {
  const prefs = personal.notifications;
  if (!prefs.enabled || !('Notification' in window) || Notification.permission !== 'granted') return;
  if (prefs.lastNotifiedDate === store.todayISO) return;

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const targetMins = (prefs.hour ?? 6) * 60 + (prefs.minute ?? 0);

  if (nowMins >= targetMins) {
    const todayRow = store.getTodayRow();
    if (!todayRow) return;
    const d = store.useDevanagariDigits;
    const fam = personal.getFamilyEventsForRow(todayRow);
    const notes = [
      todayRow.hasFestival ? todayRow.combinedNotes : '',
      fam.length ? `परिवार तिथि: ${fam.map((e) => e.title).join(', ')}` : ''
    ]
      .filter(Boolean)
      .join(' • ');

    new Notification(
      `आज का पंचांग: ${todayRow.monthHi} • तिथि ${formatDigits(todayRow.tithi, d)}`,
      {
        body: notes || `विक्रम संवत ${formatDigits(todayRow.vikramYear, d)} — आपका दिन शुभ हो!`,
        icon: './assets/icons/icon.svg'
      }
    );
    personal.setNotificationPrefs({ lastNotifiedDate: store.todayISO });
  }
}

// ==========================================================================
// CTRL+K UNIVERSAL COMMAND PALETTE (Hinglish Fuzzy Search)
// ==========================================================================
function setupCommandPalette() {
  const modal = document.getElementById('cmdModal');
  const input = document.getElementById('cmdSearchInput');
  const resultsEl = document.getElementById('cmdResults');
  if (!modal || !input || !resultsEl) return;

  const renderPaletteResults = (query) => {
    const d = store.useDevanagariDigits;
    const q = query.trim();
    const items = [];

    if (!q) {
      items.push(
        { type: 'nav', route: 'calendar', title: 'मासिक पंचांग खोलें', sub: 'कैलेंडर व 3 ड्रॉपडाउन', badge: 'पेज' },
        { type: 'nav', route: 'today', title: 'आज का पंचांग, नक्षत्र व २४ घंटे की होरा', sub: 'सूर्योदय, चौघड़िया व राहुकाल', badge: 'पेज' },
        { type: 'nav', route: 'tools', title: '१०८ जप माला, शुभ मुहूर्त व पूजा संकल्प', sub: 'व्रत कथा, परिवार तिथि व कनवर्टर', badge: 'साधन' },
        { type: 'nav', route: 'festivals', title: 'सभी पर्व एवं व्रत खोजें', sub: 'एकादशी, पूर्णिमा, अमावस्या', badge: 'पर्व' }
      );
    }

    if (q && personal.familyEvents.length > 0) {
      personal.familyEvents
        .filter((ev) => `${ev.title} ${ev.monthHi} ${ev.tithi}`.toLowerCase().includes(q.toLowerCase()))
        .slice(0, 4)
        .forEach((ev) => {
          items.push({
            type: 'nav',
            route: 'tools',
            title: ev.title,
            sub: `परिवार तिथि • ${ev.monthHi} तिथि ${formatDigits(ev.tithi, d)}`,
            badge: 'परिवार'
          });
        });
    }

    if (q) {
      store.months
        .filter((m) => `${m.nameHi} ${m.name} ${m.year}`.toLowerCase().includes(q.toLowerCase()))
        .slice(0, 4)
        .forEach((m) => {
          items.push({
            type: 'month',
            monthIndex: m.index,
            title: `${m.nameHi} (संवत ${formatDigits(m.year, d)})`,
            sub: `ऋतु: ${m.ritu || '—'} • ${formatDigits(m.festivalCount, d)} पर्व`,
            badge: 'माह'
          });
        });
    }

    const festPool = q
      ? store.festivals.filter((r) => matchesFuzzyQuery(r, q)).slice(0, 10)
      : store.getUpcomingFestivals(4);

    festPool.forEach((r) => {
      items.push({
        type: 'day',
        rowId: r.id,
        title: r.combinedNotes,
        sub: `${r.monthHi} • तिथि ${formatDigits(r.tithi, d)} • ${formatGregorianShort(r.isoDate, d)}`,
        badge: r.isPast ? 'बीत चुका' : 'पर्व'
      });
    });

    if (items.length === 0) {
      resultsEl.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-secondary);">"${escapeHtml(q)}" के लिए कोई परिणाम नहीं मिला।</div>`;
      return;
    }

    resultsEl.innerHTML = items
      .map(
        (it, idx) => `
        <button type="button" class="cmd-item" data-cmd-idx="${idx}">
          <div>
            <div class="cmd-item-title">${escapeHtml(it.title)}</div>
            <div class="cmd-item-sub">${escapeHtml(it.sub)}</div>
          </div>
          <span class="badge">${escapeHtml(it.badge)}</span>
        </button>
      `
      )
      .join('');

    resultsEl.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = items[Number(btn.dataset.cmdIdx)];
        modal.close();
        if (chosen.type === 'nav') {
          navigate(chosen.route);
        } else if (chosen.type === 'month') {
          store.setSelectedMonth(chosen.monthIndex);
          navigate('calendar');
        } else if (chosen.type === 'day') {
          const row = store.rows[chosen.rowId];
          if (row && row.hasFestival) openFestivalModal(row);
          else if (row) openDayModal(row);
        }
      });
    });
  };

  window.openCommandPalette = () => {
    input.value = '';
    renderPaletteResults('');
    if (!modal.open) modal.showModal();
    setTimeout(() => input.focus(), 40);
  };

  input.addEventListener('input', (e) => renderPaletteResults(e.target.value));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });
}

function bindGlobalControls() {
  const themeNames = { dark: 'ऑब्सीडियन डार्क', bhagwa: 'भगवा थीम', light: 'पेपर लाइट' };

  document.getElementById('quickThemeBtn')?.addEventListener('click', () => {
    const next = store.cycleTheme();
    showToast(`थीम: ${themeNames[next]}`);
  });

  document.getElementById('quickTodayBtn')?.addEventListener('click', () => {
    store.jumpToDate(store.todayISO);
    navigate('today');
  });

  document.getElementById('quickSearchBtn')?.addEventListener('click', () => {
    if (window.openCommandPalette) window.openCommandPalette();
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (window.openCommandPalette) window.openCommandPalette();
      return;
    }

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (e.key === '/') {
      e.preventDefault();
      if (window.openCommandPalette) window.openCommandPalette();
    } else if (e.key.toLowerCase() === 't') {
      store.jumpToDate(store.todayISO);
      navigate('today');
    }
  });

  window.addEventListener('hashchange', () => renderCurrentRoute());
  window.addEventListener('online', () => {
    showToast('इंटरनेट वापस आया — डेटा सिंक हो रहा है');
    store.syncFromNetwork(store.rows.length > 0);
  });
  window.addEventListener('offline', () => {
    store.status = 'offline';
    updateSyncBadge();
    showToast('ऑफलाइन मोड सक्रिय');
  });
}

async function bootstrap() {
  registerServiceWorker();
  setupPwaInstall();
  initModalHandlers();
  setupCommandPalette();
  bindGlobalControls();
  applyLanguageLabels();
  refreshIcons();
  scheduleHinduDayRollover();

  store.subscribe((event) => {
    updateSyncBadge();
    if (['ready', 'numerals', 'location', 'lang'].includes(event)) {
      renderCurrentRoute();
    }
  });

  personal.subscribe((area) => {
    if (['import', 'family', 'notes'].includes(area)) {
      if (area === 'import') store.reloadBookmarks();
      renderCurrentRoute();
    }
  });

  await store.init();
  updateSyncBadge();
  handleIncomingWebShare();
  checkDailyNotification();
}

bootstrap();