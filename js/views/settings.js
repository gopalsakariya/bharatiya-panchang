import { CONFIG, INDIAN_CITIES } from '../config.js';
import { store } from '../store.js';
import { personal } from '../personal.js';
import { searchGlobalLocations } from '../apiExtras.js';
import { canInstallPwa, triggerPwaInstall } from '../app.js';
import { escapeHtml, formatDigits, showToast, refreshIcons } from '../utils.js';

function parseCsvToPanchangRows(csvText) {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) throw new Error('CSV फाइल खाली है');

  const splitCsvLine = (line) => {
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  };

  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
}

export function renderSettings(container) {
  const d = store.useDevanagariDigits;
  const updatedText = store.lastUpdated
    ? new Date(store.lastUpdated).toLocaleString('hi-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : 'अभी तक सिंक नहीं हुआ';

  const installAvailable = canInstallPwa();
  const notifPrefs = personal.notifications;
  const notifTimeVal = `${String(notifPrefs.hour ?? 6).padStart(2, '0')}:${String(notifPrefs.minute ?? 0).padStart(2, '0')}`;
  const mergedDatesCount = Object.keys(store.mergedEventsMap || {}).length;
  const hPrefs = store.holidayPrefs || { nationalGovt: true, bank: true, global: true };

  const isPresetCity = INDIAN_CITIES.some((c) => c.id === store.location.id);
  const cityOptions = [
    !isPresetCity
      ? `<option value="custom_active" selected>📍 ${escapeHtml(store.location.name)}</option>`
      : '',
    ...INDIAN_CITIES.map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${store.location.id === c.id ? 'selected' : ''}>${escapeHtml(c.name)} (${escapeHtml(c.nameEn)})</option>`
    )
  ].join('');

  container.innerHTML = `
    <div class="stack-md">
      <!-- Location for Sunrise, Sunset, Choghadiya & Hora (Global Village/Town/City Search + Preset + GPS) -->
      <section class="card stack-sm">
        <h2 class="section-title"><i data-lucide="map-pin"></i> वैश्विक शहर / गाँव एवं सूर्योदय सेटिंग</h2>
        <p class="setting-desc">
          विश्व के किसी भी गाँव, कस्बे या शहर का नाम खोजें — सूर्योदय, सूर्यास्त, चौघड़िया, होरा और चंद्र दर्शन आकाश स्थिति उसी स्थान के अनुसार चलेंगे।
        </p>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <div class="search-bar" style="flex:1; min-width:210px;">
            <i data-lucide="search"></i>
            <input type="search" id="globalCitySearchInput" class="text-input" placeholder="गाँव या शहर खोजें (जैसे: Bela, Morbi, Dwarka, Ujjain)...">
          </div>
          <button type="button" class="btn btn-soft" id="globalCitySearchBtn">खोजें</button>
        </div>

        <div id="globalCitySearchResults" class="chip-row chip-wrap hidden"></div>

        <div class="grid-2" style="align-items:center;">
          <select id="citySelect" class="select-input" aria-label="शहर चुनें">
            ${cityOptions}
          </select>

          <button type="button" class="btn btn-soft" id="useGpsBtn">
            <i data-lucide="locate-fixed"></i> वर्तमान GPS लोकेशन उपयोग करें
          </button>
        </div>

        <div style="font-size:0.8rem; color:var(--text-muted);">
          सक्रिय स्थान: <strong>${escapeHtml(store.location.name)}</strong> (${store.location.lat.toFixed(3)}°N, ${store.location.lng.toFixed(3)}°E)
        </div>
      </section>

      <!-- Perpetual National, Govt Dept, RBI Bank & Global Observances Control -->
      <section class="card stack-sm">
        <h2 class="section-title"><i data-lucide="calendar-check"></i> राष्ट्रीय, बैंक एवं वैश्विक अवकाश (हर वर्ष स्वतः गणना)</h2>
        <p class="setting-desc">
          सभी वर्षों के लिए राष्ट्रीय/सरकारी अवकाश, RBI बैंक अवकाश (द्वितीय/चतुर्थ शनिवार व वार्षिक लेखाबंदी) और प्रमुख वैश्विक दिवस बिना डुप्लीकेट के कैलेंडर में जुड़ते हैं।
        </p>

        <div class="setting-row">
          <div>
            <div class="setting-title">राष्ट्रीय एवं सरकारी विभाग अवकाश</div>
            <div class="setting-desc">गणतंत्र दिवस, स्वतंत्रता दिवस, गांधी जयंती, संविधान दिवस, सेना/विज्ञान/शिक्षक दिवस व राजपत्रित पर्व</div>
          </div>
          <button type="button" class="btn btn-sm ${hPrefs.nationalGovt ? 'btn-primary' : ''}" data-holiday-toggle="nationalGovt">
            ${hPrefs.nationalGovt ? 'चालू ✓' : 'बंद'}
          </button>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-title">RBI बैंक अवकाश (Bank Holidays)</div>
            <div class="setting-desc">प्रत्येक माह का द्वितीय व चतुर्थ शनिवार, १ अप्रैल वार्षिक लेखाबंदी एवं वित्तीय वर्ष समापन</div>
          </div>
          <button type="button" class="btn btn-sm ${hPrefs.bank ? 'btn-primary' : ''}" data-holiday-toggle="bank">
            ${hPrefs.bank ? 'चालू ✓' : 'बंद'}
          </button>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-title">प्रमुख वैश्विक दिवस (Global Observances)</div>
            <div class="setting-desc">अंतर्राष्ट्रीय योग दिवस, पृथ्वी दिवस, महिला दिवस, पर्यावरण दिवस, मातृ व पितृ दिवस</div>
          </div>
          <button type="button" class="btn btn-sm ${hPrefs.global ? 'btn-primary' : ''}" data-holiday-toggle="global">
            ${hPrefs.global ? 'चालू ✓' : 'बंद'}
          </button>
        </div>
      </section>

      <!-- Daily Morning Panchang & Family Tithi Notifications -->
      <section class="card stack-sm">
        <h2 class="section-title"><i data-lucide="bell-ring"></i> प्रातःकालीन पंचांग एवं पर्व रिमाइंडर</h2>

        <div class="setting-row">
          <div>
            <div class="setting-title">दैनिक पंचांग नोटिफिकेशन</div>
            <div class="setting-desc">आज की तिथि, पर्व और परिवार तिथि की सूचना पाएँ</div>
          </div>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <input type="time" id="notifTimeInput" class="text-input" style="width:auto; padding:6px 10px;" value="${escapeHtml(notifTimeVal)}">
            <button type="button" class="btn btn-sm ${notifPrefs.enabled ? 'btn-primary' : ''}" id="toggleNotifBtn">
              ${notifPrefs.enabled ? 'चालू ✓' : 'चालू करें'}
            </button>
            <button type="button" class="btn btn-sm" id="testNotifBtn">टेस्ट</button>
          </div>
        </div>
      </section>

      <!-- Appearance, Language & Theme -->
      <section class="card stack-sm">
        <h2 class="section-title"><i data-lucide="palette"></i> थीम, भाषा एवं डिस्प्ले</h2>

        <div class="theme-grid" id="themePickerGrid">
          <button type="button" class="theme-option ${store.theme === 'dark' ? 'active' : ''}" data-theme-pick="dark">
            <div class="theme-swatch" style="background:linear-gradient(90deg, #0b0d12 50%, #ff8f26 50%);"></div>
            <strong>ऑब्सीडियन डार्क</strong>
            <span class="setting-desc">आधुनिक डार्क मोड</span>
          </button>

          <button type="button" class="theme-option ${store.theme === 'bhagwa' ? 'active' : ''}" data-theme-pick="bhagwa">
            <div class="theme-swatch" style="background:linear-gradient(90deg, #fff7ea 50%, #d84315 50%);"></div>
            <strong>भगवा थीम</strong>
            <span class="setting-desc">पारंपरिक केसरिया</span>
          </button>

          <button type="button" class="theme-option ${store.theme === 'light' ? 'active' : ''}" data-theme-pick="light">
            <div class="theme-swatch" style="background:linear-gradient(90deg, #f5f7fa 50%, #ea580c 50%);"></div>
            <strong>पेपर लाइट</strong>
            <span class="setting-desc">साफ़ व न्यूनतम</span>
          </button>
        </div>

        <div class="setting-row" style="margin-top:8px;">
          <div>
            <div class="setting-title">नेविगेशन एवं वॉइस भाषा</div>
            <div class="setting-desc">ऐप मेनू और ऑडियो वॉइस की भाषा चुनें</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${store.lang === 'hi' ? 'btn-primary' : ''}" data-lang-pick="hi">हिन्दी</button>
            <button type="button" class="btn btn-sm ${store.lang === 'gu' ? 'btn-primary' : ''}" data-lang-pick="gu">ગુજરાતી</button>
            <button type="button" class="btn btn-sm ${store.lang === 'en' ? 'btn-primary' : ''}" data-lang-pick="en">English</button>
          </div>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-title">देवनागरी अंक (१, २, ३)</div>
            <div class="setting-desc">तिथियों, वर्षों और तारीखों को हिन्दी अंकों में दिखाएँ</div>
          </div>
          <button type="button" class="btn btn-sm ${d ? 'btn-primary' : ''}" id="toggleDigitsBtn">
            ${d ? 'चालू (१२३)' : 'बंद (123)'}
          </button>
        </div>
      </section>

      <!-- Personal Data Backup & Restore -->
      <section class="card">
        <h2 class="section-title" style="margin-bottom:6px;"><i data-lucide="shield-check"></i> निजी डेटा बैकअप (परिवार तिथि, नोट्स व माला)</h2>

        <div class="setting-row">
          <div>
            <div class="setting-title">निजी बैकअप एक्सपोर्ट</div>
            <div class="setting-desc">${formatDigits(personal.familyEvents.length, d)} परिवार तिथि • ${formatDigits(Object.keys(personal.notes).length, d)} नोट्स • ${formatDigits(personal.vratLog.size, d)} व्रत • ${formatDigits(personal.mala.totalMalas, d)} माला</div>
          </div>
          <button type="button" class="btn btn-sm btn-soft" id="exportPersonalBtn">
            <i data-lucide="download"></i> बैकअप सेव
          </button>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-title">निजी बैकअप रीस्टोर (Import)</div>
            <div class="setting-desc">दूसरे फोन या पुराने बैकअप JSON से अपना डेटा वापस लाएँ</div>
          </div>
          <div>
            <input type="file" id="importPersonalInput" accept=".json,application/json" class="hidden">
            <button type="button" class="btn btn-sm" id="importPersonalBtn">
              <i data-lucide="upload"></i> फाइल चुनें
            </button>
          </div>
        </div>
      </section>

      <!-- Custom Google Sheet URL, Non-Destructive Event Merge & CSV Override -->
      <section class="card stack-sm">
        <h2 class="section-title"><i data-lucide="database"></i> कस्टम पर्व मर्ज (CSV/JSON) एवं शीट स्रोत</h2>
        <p class="setting-desc">
          मुख्य शीट को बदले बिना अपने समाज, मंदिर या परिवार के विशेष पर्वों की CSV/JSON फाइल मर्ज करें, या कस्टम OpenSheet URL जोड़ें।
        </p>

        <div class="setting-row" style="padding-top:4px;">
          <div>
            <div class="setting-title">कस्टम पर्व / कार्यक्रम मर्ज करें (Non-Destructive)</div>
            <div class="setting-desc">GregorianDate और Notes कॉलम वाली CSV या JSON चुनें (${formatDigits(mergedDatesCount, d)} तिथियाँ मर्ज्ड)</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <input type="file" id="mergeEventsInput" accept=".csv,.json,text/csv,application/json" class="hidden">
            <button type="button" class="btn btn-sm btn-soft" id="mergeEventsBtn">
              <i data-lucide="git-merge"></i> पर्व मर्ज करें
            </button>
            ${
              mergedDatesCount > 0
                ? `<button type="button" class="btn btn-sm" id="clearMergedEventsBtn" style="color:var(--danger);">मर्ज हटाएँ</button>`
                : ''
            }
          </div>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <input type="url" id="customApiUrlInput" class="text-input" style="flex:1; min-width:220px;" placeholder="https://opensheet.elk.sh/..." value="${escapeHtml(store.customApiUrl)}">
          <button type="button" class="btn btn-sm btn-soft" id="saveCustomApiBtn">URL सेव व सिंक</button>
          ${store.customApiUrl ? '<button type="button" class="btn btn-sm" id="resetCustomApiBtn">डिफ़ॉल्ट शीट</button>' : ''}
        </div>

        <div class="setting-row" style="padding-top:8px;">
          <div>
            <div class="setting-title">पूर्ण पंचांग CSV फाइल इम्पोर्ट</div>
            <div class="setting-desc">GregorianDate, MonthName, Tithi, VikramYear कॉलम वाली CSV लोड करें</div>
          </div>
          <div>
            <input type="file" id="importCsvInput" accept=".csv,text/csv" class="hidden">
            <button type="button" class="btn btn-sm" id="importCsvBtn">
              <i data-lucide="file-spreadsheet"></i> CSV चुनें
            </button>
          </div>
        </div>
      </section>

      <!-- PWA & Offline Storage -->
      <section class="card">
        <h2 class="section-title" style="margin-bottom:6px;"><i data-lucide="hard-drive"></i> ऑफलाइन पंचांग डेटा एवं ऐप</h2>

        <div class="setting-row">
          <div>
            <div class="setting-title">ऐप इंस्टॉल (PWA)</div>
            <div class="setting-desc">मोबाइल या डेस्कटॉप पर नेटिव ऐप की तरह इंस्टॉल करें</div>
          </div>
          <button type="button" class="btn btn-sm btn-primary" id="settingsInstallBtn" ${installAvailable ? '' : 'disabled'}>
            <i data-lucide="download"></i> ${installAvailable ? 'इंस्टॉल करें' : 'इंस्टॉल्ड / ब्राउज़र मेनू'}
          </button>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-title">पंचांग शीट सिंक स्थिति</div>
            <div class="setting-desc">अंतिम अपडेट: ${escapeHtml(updatedText)} • ${formatDigits(store.rows.length, d)} दिन लोडेड</div>
          </div>
          <button type="button" class="btn btn-sm btn-soft" id="forceSyncBtn">
            <i data-lucide="refresh-cw"></i> अभी सिंक करें
          </button>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-title">शीट डेटा बैकअप (JSON)</div>
            <div class="setting-desc">संपूर्ण पंचांग शीट को लोकल फाइल के रूप में डाउनलोड करें</div>
          </div>
          <button type="button" class="btn btn-sm" id="exportJsonBtn">
            <i data-lucide="file-down"></i> एक्सपोर्ट
          </button>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-title">ऐप कैश रीसेट करें</div>
            <div class="setting-desc">पुराना कैश साफ़ करके ताज़ा डेटा व कोड लोड करें (निजी डेटा सुरक्षित रहेगा)</div>
          </div>
          <button type="button" class="btn btn-sm" id="clearCacheBtn" style="color:var(--danger);">
            <i data-lucide="trash-2"></i> साफ़ करें
          </button>
        </div>
      </section>

      <!-- Keyboard Shortcuts & About -->
      <section class="card">
        <h2 class="section-title" style="margin-bottom:10px;"><i data-lucide="keyboard"></i> कीबोर्ड शॉर्टकट एवं जानकारी</h2>
        <div class="detail-kv-grid">
          <div class="detail-kv">
            <div class="detail-kv-label">त्वरित खोज (Command Palette)</div>
            <div class="detail-kv-val">Ctrl + K या /</div>
          </div>
          <div class="detail-kv">
            <div class="detail-kv-label">आज का पंचांग</div>
            <div class="detail-kv-val">T</div>
          </div>
          <div class="detail-kv">
            <div class="detail-kv-label">माह बदलें (कैलेंडर)</div>
            <div class="detail-kv-val">← / → Arrow</div>
          </div>
          <div class="detail-kv">
            <div class="detail-kv-label">संस्करण</div>
            <div class="detail-kv-val">v${escapeHtml(CONFIG.APP_VERSION)}</div>
          </div>
        </div>
      </section>
    </div>
  `;

  // Holiday Category Toggles
  container.querySelectorAll('[data-holiday-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.holidayToggle;
      store.setHolidayPrefs({ [key]: !hPrefs[key] });
      showToast('अवकाश श्रेणी अपडेट की गई');
      renderSettings(container);
      refreshIcons(container);
    });
  });

  // Global Geocoding Search (Multi-line wrapping results)
  const gSearchInput = container.querySelector('#globalCitySearchInput');
  const gSearchResults = container.querySelector('#globalCitySearchResults');

  const runGlobalCitySearch = async () => {
    const q = gSearchInput.value.trim();
    if (q.length < 2) {
      showToast('कम से कम २ अक्षर लिखें');
      return;
    }
    gSearchResults.classList.remove('hidden');
    gSearchResults.innerHTML = `<span class="badge">स्थान खोजा जा रहा है...</span>`;
    const places = await searchGlobalLocations(q, 12);
    if (places.length === 0) {
      gSearchResults.innerHTML = `<span class="badge">कोई स्थान नहीं मिला</span>`;
      return;
    }
    gSearchResults.innerHTML = places
      .map(
        (p, idx) =>
          `<button type="button" class="chip" data-gcity-idx="${idx}">${escapeHtml(p.name)}</button>`
      )
      .join('');
    gSearchResults.querySelectorAll('[data-gcity-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = places[Number(btn.dataset.gcityIdx)];
        if (chosen) {
          store.setLocation(chosen);
          showToast(`स्थान सेट: ${chosen.name}`);
          renderSettings(container);
          refreshIcons(container);
        }
      });
    });
  };

  container.querySelector('#globalCitySearchBtn')?.addEventListener('click', runGlobalCitySearch);
  gSearchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runGlobalCitySearch();
    }
  });

  // City selector
  container.querySelector('#citySelect')?.addEventListener('change', (e) => {
    const city = INDIAN_CITIES.find((c) => c.id === e.target.value);
    if (city) {
      store.setLocation(city);
      showToast(`स्थान अपडेट: ${city.name}`);
    }
  });

  // Live GPS button
  container.querySelector('#useGpsBtn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('इस ब्राउज़र में GPS उपलब्ध नहीं है');
      return;
    }
    showToast('GPS लोकेशन प्राप्त की जा रही है...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        store.setLocation({
          id: 'gps',
          name: 'मेरा स्थान (GPS)',
          nameEn: 'My Location',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
        showToast('सटीक GPS लोकेशन सेट हो गई!');
        renderSettings(container);
        refreshIcons(container);
      },
      () => {
        showToast('लोकेशन अनुमति नहीं मिली — कृपया सूची से शहर चुनें');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  });

  // Notifications setup
  container.querySelector('#notifTimeInput')?.addEventListener('change', (e) => {
    const [hh, mm] = String(e.target.value || '06:00').split(':').map(Number);
    personal.setNotificationPrefs({ hour: hh || 6, minute: mm || 0 });
    showToast('रिमाइंडर समय सेव किया गया');
  });

  container.querySelector('#toggleNotifBtn')?.addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('इस ब्राउज़र में नोटिफिकेशन समर्थित नहीं है');
      return;
    }
    if (personal.notifications.enabled) {
      personal.setNotificationPrefs({ enabled: false });
      renderSettings(container);
      refreshIcons(container);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      personal.setNotificationPrefs({ enabled: true });
      showToast('दैनिक पंचांग रिमाइंडर चालू हो गया!');
      renderSettings(container);
      refreshIcons(container);
    } else {
      showToast('कृपया ब्राउज़र सेटिंग से नोटिफिकेशन अनुमति दें');
    }
  });

  container.querySelector('#testNotifBtn')?.addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('नोटिफिकेशन उपलब्ध नहीं');
      return;
    }
    if (Notification.permission !== 'granted') {
      await Notification.requestPermission();
    }
    if (Notification.permission === 'granted') {
      const todayRow = store.getTodayRow();
      const title = todayRow
        ? `भारतीय पंचांग: ${todayRow.monthHi} • तिथि ${formatDigits(todayRow.tithi, d)}`
        : 'भारतीय पंचांग रिमाइंडर';
      const body = todayRow?.hasFestival
        ? `विशेष: ${todayRow.combinedNotes}`
        : 'आपका दिन मंगलमय एवं शुभ हो!';
      new Notification(title, { body, icon: './assets/icons/icon.svg' });
    }
  });

  // Theme picker
  container.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.applyTheme(btn.dataset.themePick);
      renderSettings(container);
      refreshIcons(container);
    });
  });

  // Language switcher
  container.querySelectorAll('[data-lang-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setLanguage(btn.dataset.langPick);
      showToast('भाषा अपडेट की गई');
    });
  });

  // Digits toggle
  container.querySelector('#toggleDigitsBtn')?.addEventListener('click', () => {
    store.setDevanagariDigits(!store.useDevanagariDigits);
    showToast(store.useDevanagariDigits ? 'देवनागरी अंक चालू किए गए' : 'अंग्रेजी अंक चालू किए गए');
  });

  // Non-Destructive Custom Event CSV/JSON Merge
  const mergeInput = container.querySelector('#mergeEventsInput');
  container.querySelector('#mergeEventsBtn')?.addEventListener('click', () => mergeInput?.click());
  mergeInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rawRows = file.name.toLowerCase().endsWith('.json')
        ? JSON.parse(text)
        : parseCsvToPanchangRows(text);
      const count = store.mergeCustomEvents(rawRows);
      showToast(`${formatDigits(count, d)} कस्टम पर्व कैलेंडर में मर्ज हो गए!`);
      renderSettings(container);
      refreshIcons(container);
    } catch (err) {
      showToast(err.message || 'मर्ज करने में त्रुटि');
    }
    mergeInput.value = '';
  });

  container.querySelector('#clearMergedEventsBtn')?.addEventListener('click', () => {
    store.clearMergedEvents();
    showToast('मर्ज किए गए कस्टम पर्व हटाए गए');
    renderSettings(container);
    refreshIcons(container);
  });

  // Custom API URL & Full CSV Import
  container.querySelector('#saveCustomApiBtn')?.addEventListener('click', async () => {
    const val = container.querySelector('#customApiUrlInput').value;
    showToast('कस्टम शीट से सिंक हो रहा है...');
    const ok = await store.setCustomApiUrl(val);
    showToast(ok ? 'कस्टम शीट लोड हो गई!' : 'URL से डेटा लोड नहीं हो सका');
    renderSettings(container);
    refreshIcons(container);
  });

  container.querySelector('#resetCustomApiBtn')?.addEventListener('click', async () => {
    await store.setCustomApiUrl('');
    showToast('मुख्य पंचांग शीट पुनः सक्रिय');
    renderSettings(container);
    refreshIcons(container);
  });

  const csvInput = container.querySelector('#importCsvInput');
  container.querySelector('#importCsvBtn')?.addEventListener('click', () => csvInput?.click());
  csvInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseCsvToPanchangRows(text);
      const count = store.importCustomRows(rows);
      showToast(`CSV से ${formatDigits(count, d)} दिन सफलतापूर्वक लोड हुए!`);
      renderSettings(container);
      refreshIcons(container);
    } catch (err) {
      showToast(err.message || 'CSV फाइल पढ़ने में त्रुटि');
    }
    csvInput.value = '';
  });

  // Export Personal Bundle
  container.querySelector('#exportPersonalBtn')?.addEventListener('click', () => {
    const bundle = personal.exportBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panchang-personal-backup-${store.todayISO}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('निजी डेटा बैकअप डाउनलोड हुआ');
  });

  // Import Personal Bundle
  const fileInput = container.querySelector('#importPersonalInput');
  container.querySelector('#importPersonalBtn')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      personal.importBundle(text);
      showToast('निजी डेटा सफलतापूर्वक रीस्टोर हो गया!');
      renderSettings(container);
      refreshIcons(container);
    } catch {
      showToast('अमान्य JSON बैकअप फाइल');
    }
    fileInput.value = '';
  });

  // PWA Install
  container.querySelector('#settingsInstallBtn')?.addEventListener('click', async () => {
    const ok = await triggerPwaInstall();
    if (ok) {
      renderSettings(container);
      refreshIcons(container);
    }
  });

  // Force Sync
  container.querySelector('#forceSyncBtn')?.addEventListener('click', async () => {
    showToast('गूगल शीट से ताज़ा डेटा लाया जा रहा है...');
    const ok = await store.syncFromNetwork(true, null);
    showToast(ok ? 'डेटा सफलतापूर्वक सिंक हो गया!' : 'सिंक विफल — ऑफलाइन कैश सक्रिय है');
    renderSettings(container);
    refreshIcons(container);
  });

  // Export Sheet JSON
  container.querySelector('#exportJsonBtn')?.addEventListener('click', () => {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.DATA) || JSON.stringify(store.rows, null, 2);
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bharatiya-panchang-sheet-${store.todayISO}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('शीट JSON बैकअप डाउनलोड हुआ');
  });

  // Clear Cache (keeps personal notes, family tithis & mala safe)
  container.querySelector('#clearCacheBtn')?.addEventListener('click', async () => {
    store.clearCache();
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    showToast('कैश साफ़ किया गया — रीलोड हो रहा है...');
    setTimeout(() => window.location.reload(), 650);
  });
}