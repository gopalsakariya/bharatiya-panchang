import { INDIAN_CITIES } from './config.js';
import { store } from './store.js';
import { canInstallPwa, triggerPwaInstall } from './app.js';
import { escapeHtml, formatDigits, showToast, refreshIcons } from './utils.js';

const DIALOG_IDS = ['dayModal', 'festivalModal', 'posterModal', 'cmdModal', 'androidDrawerModal'];

/**
 * 1. Android Hardware Back Button / Edge-Swipe Gesture Integration
 * Pushing a lightweight history entry whenever a bottom sheet opens ensures
 * pressing Android's system Back button closes the sheet instead of exiting the PWA.
 */
function setupAndroidBackNavigation() {
  const pushedStack = [];
  let ignoringPop = false;

  const getOpenDialogs = () =>
    DIALOG_IDS.map((id) => document.getElementById(id)).filter((el) => el && el.open);

  // Watch for any dialog opening or closing
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type !== 'attributes' || m.attributeName !== 'open') continue;
      const dialog = m.target;
      if (!DIALOG_IDS.includes(dialog.id)) continue;

      if (dialog.open) {
        if (!pushedStack.includes(dialog.id)) {
          pushedStack.push(dialog.id);
          window.history.pushState({ androidSheet: dialog.id }, '', window.location.href);
        }
      } else {
        const idx = pushedStack.lastIndexOf(dialog.id);
        if (idx !== -1) {
          pushedStack.splice(idx, 1);
          if (!ignoringPop && window.history.state?.androidSheet === dialog.id) {
            window.history.back();
          }
        }
      }
    }
  });

  DIALOG_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) observer.observe(el, { attributes: true, attributeFilter: ['open'] });
  });

  window.addEventListener('popstate', () => {
    const openDialogs = getOpenDialogs();
    if (openDialogs.length > 0) {
      ignoringPop = true;
      const topDialog = openDialogs[openDialogs.length - 1];
      topDialog.close();
      setTimeout(() => {
        ignoringPop = false;
      }, 60);
    }
  });
}

/**
 * 2. Native Drag-to-Dismiss Gesture for Android Bottom Sheets
 */
function setupSheetDragToDismiss() {
  const attachDrag = (dialogId, sheetSelector) => {
    const dialog = document.getElementById(dialogId);
    const sheet = dialog?.querySelector(sheetSelector);
    if (!dialog || !sheet) return;

    let startY = 0;
    let currentY = 0;
    let dragging = false;

    sheet.addEventListener(
      'touchstart',
      (e) => {
        if (window.innerWidth > 900) return;
        // Only start drag when scrolled to the very top of the sheet
        if (sheet.scrollTop > 4) return;
        startY = e.touches[0].clientY;
        currentY = startY;
        dragging = true;
        sheet.style.transition = 'none';
      },
      { passive: true }
    );

    sheet.addEventListener(
      'touchmove',
      (e) => {
        if (!dragging) return;
        currentY = e.touches[0].clientY;
        const deltaY = currentY - startY;
        if (deltaY > 0) {
          sheet.style.transform = `translateY(${deltaY}px)`;
        }
      },
      { passive: true }
    );

    sheet.addEventListener(
      'touchend',
      () => {
        if (!dragging) return;
        dragging = false;
        const deltaY = currentY - startY;
        sheet.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';

        if (deltaY > 110) {
          sheet.style.transform = 'translateY(100%)';
          setTimeout(() => {
            dialog.close();
            sheet.style.transform = '';
            sheet.style.transition = '';
          }, 180);
        } else {
          sheet.style.transform = '';
          setTimeout(() => {
            sheet.style.transition = '';
          }, 210);
        }
      },
      { passive: true }
    );
  };

  attachDrag('dayModal', '.dialog-sheet');
  attachDrag('festivalModal', '.dialog-sheet');
  attachDrag('posterModal', '.poster-sheet');
  attachDrag('cmdModal', '.cmd-sheet');
  attachDrag('androidDrawerModal', '.dialog-sheet');
}

/**
 * 3. Material Touch Ripple + Subtle Haptic Feedback on Android
 */
function setupTouchFeedback() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (window.innerWidth > 900) return;
      const target = e.target.closest('.bottom-tab, .btn, .icon-btn, .day-cell, .chip, .festival-item, .mobile-brand-dot');
      if (!target || target.disabled) return;

      // Subtle native tap vibration on navigation tabs & calendar day cells
      if (navigator.vibrate && (target.classList.contains('bottom-tab') || target.classList.contains('day-cell'))) {
        navigator.vibrate(8);
      }

      target.classList.add('m3-ripple');
      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const wave = document.createElement('span');
      wave.className = 'm3-ripple-wave';
      wave.style.width = `${size}px`;
      wave.style.height = `${size}px`;
      wave.style.left = `${e.clientX - rect.left - size / 2}px`;
      wave.style.top = `${e.clientY - rect.top - size / 2}px`;
      target.appendChild(wave);
      setTimeout(() => wave.remove(), 500);
    },
    { passive: true }
  );
}

/**
 * 4. Mobile Poster Studio Tabbed Switcher (Preview vs Edit)
 */
function setupMobilePosterTabs() {
  const posterModal = document.getElementById('posterModal');
  const posterSheet = posterModal?.querySelector('.poster-sheet');
  const workspace = document.getElementById('posterWorkspace');
  if (!posterModal || !posterSheet || !workspace) return;

  const ensureTabs = () => {
    if (posterSheet.querySelector('.poster-mobile-tabs')) return;

    const tabBar = document.createElement('div');
    tabBar.className = 'poster-mobile-tabs';
    tabBar.innerHTML = `
      <button type="button" class="poster-mobile-tab-btn active" data-poster-tab="preview">
        <i data-lucide="eye"></i> लाइव प्रीव्यू
      </button>
      <button type="button" class="poster-mobile-tab-btn" data-poster-tab="edit">
        <i data-lucide="sliders"></i> संपादित करें
      </button>
    `;

    posterSheet.insertBefore(tabBar, workspace);
    refreshIcons(tabBar);

    const previewPane = workspace.querySelector('.poster-preview-pane');
    const controlsPane = workspace.querySelector('.poster-controls-pane');

    const setTab = (mode) => {
      tabBar.querySelectorAll('.poster-mobile-tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.posterTab === mode);
      });
      if (mode === 'preview') {
        previewPane?.classList.remove('is-mobile-hidden');
        controlsPane?.classList.add('is-mobile-hidden');
      } else {
        previewPane?.classList.add('is-mobile-hidden');
        controlsPane?.classList.remove('is-mobile-hidden');
      }
    };

    tabBar.querySelectorAll('.poster-mobile-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.posterTab));
    });

    // Default to Preview tab whenever opened on mobile
    const obs = new MutationObserver(() => {
      if (posterModal.open) setTab('preview');
    });
    obs.observe(posterModal, { attributes: true, attributeFilter: ['open'] });
    setTab('preview');
  };

  ensureTabs();
}

/**
 * 5. Android Quick Control Bottom Sheet (Tapped from Top-Left App Icon on Mobile)
 */
function setupAndroidQuickDrawer() {
  const trigger = document.getElementById('mobileDrawerBtn');
  const drawer = document.getElementById('androidDrawerModal');
  const body = document.getElementById('androidDrawerBody');
  const closeBtn = document.getElementById('androidDrawerCloseBtn');
  if (!trigger || !drawer || !body) return;

  const renderDrawer = () => {
    const d = store.useDevanagariDigits;
    const todayRow = store.getTodayRow();
    const installReady = canInstallPwa();

    const cityOptions = INDIAN_CITIES.map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${store.location.id === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
    ).join('');

    body.innerHTML = `
      <div class="stack-sm">
        ${
          todayRow
            ? `<div class="detail-kv" style="border-left:4px solid var(--accent);">
                 <div class="detail-kv-label">आज का पंचांग (नया दिन प्रातः ४:१५ AM)</div>
                 <div class="detail-kv-val">${escapeHtml(todayRow.monthHi)} • तिथि ${escapeHtml(formatDigits(todayRow.tithi, d))}</div>
                 <div style="font-size:0.82rem; color:var(--accent); font-weight:700;">
                   विक्रम संवत ${escapeHtml(formatDigits(todayRow.vikramYear, d))} • कलियुग वर्ष ${escapeHtml(formatDigits(todayRow.kaliYuga, d))}
                 </div>
               </div>`
            : ''
        }

        ${
          installReady
            ? `<button type="button" class="btn btn-primary btn-full" id="drawerInstallBtn">
                 <i data-lucide="download"></i> Android ऐप इंस्टॉल करें
               </button>`
            : ''
        }

        <!-- Quick City Selector -->
        <div class="detail-kv stack-sm" style="gap:6px;">
          <label class="detail-kv-label" for="drawerCitySelect">सूर्योदय व चौघड़िया शहर</label>
          <select id="drawerCitySelect" class="select-input">
            ${store.location.id === 'gps' ? `<option value="gps" selected>📍 ${escapeHtml(store.location.name)}</option>` : ''}
            ${cityOptions}
          </select>
        </div>

        <!-- Quick Theme Switcher -->
        <div class="detail-kv stack-sm" style="gap:8px;">
          <span class="detail-kv-label">ऐप थीम</span>
          <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px;">
            <button type="button" class="btn btn-sm ${store.theme === 'dark' ? 'btn-primary' : ''}" data-drawer-theme="dark">डार्क</button>
            <button type="button" class="btn btn-sm ${store.theme === 'bhagwa' ? 'btn-primary' : ''}" data-drawer-theme="bhagwa">भगवा</button>
            <button type="button" class="btn btn-sm ${store.theme === 'light' ? 'btn-primary' : ''}" data-drawer-theme="light">लाइट</button>
          </div>
        </div>

        <!-- Quick Language & Numerals -->
        <div class="detail-kv stack-sm" style="gap:8px;">
          <span class="detail-kv-label">भाषा एवं अंक प्रणाली</span>
          <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px;">
            <button type="button" class="btn btn-sm ${store.lang === 'hi' ? 'btn-primary' : ''}" data-drawer-lang="hi">हिन्दी</button>
            <button type="button" class="btn btn-sm ${store.lang === 'gu' ? 'btn-primary' : ''}" data-drawer-lang="gu">ગુજરાતી</button>
            <button type="button" class="btn btn-sm ${store.lang === 'en' ? 'btn-primary' : ''}" data-drawer-lang="en">English</button>
          </div>
          <button type="button" class="btn btn-sm ${d ? 'btn-soft' : ''}" id="drawerDigitsBtn">
            देवनागरी अंक (१, २, ३): ${d ? 'चालू ✓' : 'बंद'}
          </button>
        </div>
      </div>
    `;

    body.querySelector('#drawerInstallBtn')?.addEventListener('click', async () => {
      const ok = await triggerPwaInstall();
      if (ok) drawer.close();
    });

    body.querySelector('#drawerCitySelect')?.addEventListener('change', (e) => {
      const city = INDIAN_CITIES.find((c) => c.id === e.target.value);
      if (city) {
        store.setLocation(city);
        showToast(`शहर: ${city.name}`);
      }
    });

    body.querySelectorAll('[data-drawer-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.applyTheme(btn.dataset.drawerTheme);
        renderDrawer();
      });
    });

    body.querySelectorAll('[data-drawer-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setLanguage(btn.dataset.drawerLang);
        renderDrawer();
      });
    });

    body.querySelector('#drawerDigitsBtn')?.addEventListener('click', () => {
      store.setDevanagariDigits(!store.useDevanagariDigits);
      renderDrawer();
    });

    refreshIcons(drawer);
  };

  trigger.addEventListener('click', () => {
    renderDrawer();
    if (!drawer.open) drawer.showModal();
  });

  closeBtn?.addEventListener('click', () => drawer.close());
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) drawer.close();
  });
}

function initAndroidShell() {
  setupAndroidBackNavigation();
  setupSheetDragToDismiss();
  setupTouchFeedback();
  setupMobilePosterTabs();
  setupAndroidQuickDrawer();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAndroidShell);
} else {
  initAndroidShell();
}