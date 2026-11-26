import { CONFIG, INDIAN_CITIES } from '../config.js';
import { store } from '../store.js';
import { personal } from '../personal.js';
import { canInstallPwa, triggerPwaInstall } from '../app.js';
import { escapeHtml, formatDigits, showToast, refreshIcons } from '../utils.js';

export function renderSettings(container) {
  const d = store.useDevanagariDigits;
  const updatedText = store.lastUpdated
    ? new Date(store.lastUpdated).toLocaleString('hi-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : 'अभी तक सिंक नहीं हुआ';

  const installAvailable = canInstallPwa();

  const cityOptions = INDIAN_CITIES.map(
    (c) =>
      `<option value="${escapeHtml(c.id)}" ${store.location.id === c.id ? 'selected' : ''}>${escapeHtml(c.name)} (${escapeHtml(c.nameEn)})</option>`
  ).join('');

  const isCustomGps = store.location.id === 'gps';

  container.innerHTML = `
    <div class="stack-md">
      <!-- Location for Sunrise, Sunset, Choghadiya & Rahu Kaal -->
      <section class="card stack-sm">
        <h2 class="section-title"><i data-lucide="map-pin"></i> स्थान एवं सूर्योदय सेटिंग</h2>
        <p class="setting-desc">
          सूर्योदय, सूर्यास्त, लाइव चौघड़िया, अभिजित मुहूर्त और राहुकाल आपके चुने हुए शहर के अनुसार गणना किए जाते हैं।
        </p>

        <div class="grid-2" style="align-items:center;">
          <select id="citySelect" class="select-input" aria-label="शहर चुनें">
            ${isCustomGps ? `<option value="gps" selected>📍 ${escapeHtml(store.location.name)}</option>` : ''}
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
      },
      () => {
        showToast('लोकेशन अनुमति नहीं मिली — कृपया सूची से शहर चुनें');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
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