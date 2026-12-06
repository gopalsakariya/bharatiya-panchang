import { INDIAN_CITIES } from './config.js';
import { store } from './store.js';
import { searchGlobalLocations } from './apiExtras.js';
import { isDronePlaying, toggleTanpuraDrone } from './audio.js';
import { canInstallPwa, triggerPwaInstall } from './app.js';
import { escapeHtml, formatDigits, showToast, refreshIcons } from './utils.js';

const DIALOG_IDS = ['dayModal', 'festivalModal', 'kathaModal', 'posterModal', 'cmdModal', 'androidDrawerModal'];

function setupAndroidBackNavigation() {
  const pushedStack = [];
  let programmaticBacks = 0;

  const getOpenDialogs = () =>
    DIALOG_IDS.map((id) => document.getElementById(id)).filter((el) => el && el.open);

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
          if (window.history.state?.androidSheet === dialog.id) {
            programmaticBacks += 1;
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
    if (programmaticBacks > 0) {
      programmaticBacks -= 1;
      return;
    }

    const openDialogs = getOpenDialogs();
    if (openDialogs.length > 0) {
      const topDialog = openDialogs[openDialogs.length - 1];
      const idx = pushedStack.lastIndexOf(topDialog.id);
      if (idx !== -1) pushedStack.splice(idx, 1);
      topDialog.close();
    }
  });
}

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
        if (e.target.closest('input, textarea, select, button, a')) return;
        const innerScroll = sheet.querySelector('.poster-workspace, .cmd-results');
        if (sheet.scrollTop > 4 || (innerScroll && innerScroll.scrollTop > 4)) return;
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
  attachDrag('kathaModal', '.dialog-sheet');
  attachDrag('posterModal', '.poster-sheet');
  attachDrag('cmdModal', '.cmd-sheet');
  attachDrag('androidDrawerModal', '.dialog-sheet');
}

function setupTouchFeedback() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (window.innerWidth > 900) return;
      const target = e.target.closest('.bottom-tab, .btn, .icon-btn, .day-cell, .chip, .festival-item, .mobile-brand-dot');
      if (!target || target.disabled) return;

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
    const droneActive = isDronePlaying();
    const isPresetCity = INDIAN_CITIES.some((c) => c.id === store.location.id);

    const cityOptions = [
      !isPresetCity
        ? `<option value="custom_active" selected>📍 ${escapeHtml(store.location.name)}</option>`
        : '',
      ...INDIAN_CITIES.map(
        (c) =>
          `<option value="${escapeHtml(c.id)}" ${store.location.id === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
      )
    ].join('');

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

        <!-- Global Village/City Search & Preset Selector (Multi-line wrapping results) -->
        <div class="detail-kv stack-sm" style="gap:6px;">
          <label class="detail-kv-label" for="drawerCitySelect">सूर्योदय व चौघड़िया शहर / गाँव</label>
          <div style="display:flex; gap:6px;">
            <input type="search" id="drawerCitySearchInput" class="text-input" placeholder="गाँव या शहर खोजें...">
            <button type="button" class="btn btn-sm btn-soft" id="drawerCitySearchBtn" aria-label="खोजें">
              <i data-lucide="search"></i>
            </button>
          </div>
          <div id="drawerCitySearchResults" class="chip-row chip-wrap hidden"></div>
          <select id="drawerCitySelect" class="select-input">
            ${cityOptions}
          </select>
        </div>

        <!-- Tanpura & Om Shruti Drone -->
        <button type="button" class="btn btn-sm ${droneActive ? 'btn-primary' : 'btn-soft'} btn-full" id="drawerDroneBtn">
          <i data-lucide="music"></i> तानपुरा एवं ॐ श्रुति नाद: ${droneActive ? 'चालू ✓' : 'बंद'}
        </button>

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

    const dCityInput = body.querySelector('#drawerCitySearchInput');
    const dCityResults = body.querySelector('#drawerCitySearchResults');
    body.querySelector('#drawerCitySearchBtn')?.addEventListener('click', async () => {
      const q = dCityInput.value.trim();
      if (q.length < 2) return;
      dCityResults.classList.remove('hidden');
      dCityResults.innerHTML = `<span class="badge">खोज रहा है...</span>`;
      const places = await searchGlobalLocations(q, 10);
      if (places.length === 0) {
        dCityResults.innerHTML = `<span class="badge">नहीं मिला</span>`;
        return;
      }
      dCityResults.innerHTML = places
        .map((p, idx) => `<button type="button" class="chip" data-dcity-idx="${idx}">${escapeHtml(p.name)}</button>`)
        .join('');
      dCityResults.querySelectorAll('[data-dcity-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chosen = places[Number(btn.dataset.dcityIdx)];
          if (chosen) {
            store.setLocation(chosen);
            showToast(`शहर: ${chosen.name}`);
            renderDrawer();
          }
        });
      });
    });

    body.querySelector('#drawerCitySelect')?.addEventListener('change', (e) => {
      const city = INDIAN_CITIES.find((c) => c.id === e.target.value);
      if (city) {
        store.setLocation(city);
        showToast(`शहर: ${city.name}`);
      }
    });

    body.querySelector('#drawerDroneBtn')?.addEventListener('click', () => {
      const active = toggleTanpuraDrone();
      showToast(active ? 'ॐ श्रुति नाद चालू' : 'ॐ नाद बंद');
      renderDrawer();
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
  setupAndroidQuickDrawer();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAndroidShell);
} else {
  initAndroidShell();
}