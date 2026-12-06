import { INDIAN_CITIES } from '../config.js';
import { store } from '../store.js';
import { getDayAstronomy, formatTimeIST, formatRange } from '../astronomy.js';
import { escapeHtml, formatDigits, formatGregorianFullHi, showToast } from '../utils.js';

export function renderWidget(container, { navigate, targetDate = '', params = new URLSearchParams() }) {
  const themeParam = params.get('theme');
  if (themeParam && ['dark', 'bhagwa', 'light'].includes(themeParam)) {
    store.applyTheme(themeParam);
  }

  const cityParam = params.get('city');
  const loc =
    (cityParam && INDIAN_CITIES.find((c) => c.id === cityParam.toLowerCase())) || store.location;

  const isEmbedMode = params.get('embed') === '1';
  const row = (targetDate && store.byDate.get(targetDate)) || store.getTodayRow();
  const d = store.useDevanagariDigits;

  if (!row) {
    container.innerHTML = `<div class="empty-state"><p>पंचांग विजेट डेटा लोड हो रहा है...</p></div>`;
    return;
  }

  const astro = getDayAstronomy(row.isoDate, loc.lat, loc.lng);
  const embedUrl = `${window.location.origin}${window.location.pathname}#/widget?theme=${store.theme}&city=${loc.id}&embed=1`;
  const iframeSnippet = `<iframe src="${embedUrl}" width="100%" height="340" style="border:none;border-radius:18px;overflow:hidden;" loading="lazy" title="भारतीय पंचांग विजेट"></iframe>`;

  container.innerHTML = `
    <div class="stack-md" style="max-width:560px; margin:0 auto;">
      <section class="hero-card" style="padding:20px;">
        <div class="hero-top">
          <span class="hero-pill"><i data-lucide="sun"></i> भारतीय पंचांग लाइव</span>
          <span class="hero-pill"><i data-lucide="map-pin"></i> ${escapeHtml(loc.name)}</span>
        </div>

        <h2 class="hero-tithi" style="font-size:1.75rem;">${escapeHtml(row.monthHi)} • तिथि ${escapeHtml(formatDigits(row.tithi, d))}</h2>
        <div class="hero-samvat-row" style="font-size:1.15rem;">विक्रम संवत ${escapeHtml(formatDigits(row.vikramYear, d))} • कलियुग वर्ष ${escapeHtml(formatDigits(row.kaliYuga, d))}</div>
        <p class="hero-date" style="font-size:0.92rem; margin-bottom:12px;">${escapeHtml(formatGregorianFullHi(row.isoDate, row.weekday, d))}</p>

        <div class="hero-meta-grid" style="margin-bottom:12px;">
          <div class="hero-meta-box">
            <div class="hero-meta-label">नक्षत्र एवं योग</div>
            <div class="hero-meta-value" style="font-size:0.92rem;">${escapeHtml(astro.nakshatra.nameHi)} • ${escapeHtml(astro.yoga.nameHi)}</div>
          </div>
          <div class="hero-meta-box">
            <div class="hero-meta-label">सूर्योदय / सूर्यास्त</div>
            <div class="hero-meta-value" style="font-size:0.92rem;">${escapeHtml(formatTimeIST(astro.sunrise, d))} / ${escapeHtml(formatTimeIST(astro.sunset, d))}</div>
          </div>
          <div class="hero-meta-box">
            <div class="hero-meta-label">राहुकाल</div>
            <div class="hero-meta-value" style="font-size:0.92rem;">${escapeHtml(formatRange(astro.rahuKaal.start, astro.rahuKaal.end, d))}</div>
          </div>
        </div>

        ${
          row.hasFestival
            ? `<div style="background:rgba(255,255,255,0.14); padding:10px 12px; border-radius:12px; font-size:0.9rem; font-weight:700; margin-bottom:12px;">
                 ✨ ${escapeHtml(row.combinedNotes)}
               </div>`
            : ''
        }

        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <a href="#/calendar" target="_top" class="btn btn-sm" style="background:rgba(255,255,255,0.18); border-color:rgba(255,255,255,0.3); color:#fff;">
            <i data-lucide="calendar-days"></i> पूरा पंचांग खोलें
          </a>
          <span style="font-size:0.78rem; font-weight:700; opacity:0.9;">tithi.thegopal.com</span>
        </div>
      </section>

      ${
        !isEmbedMode
          ? `<section class="card stack-sm">
               <div class="section-header" style="margin-bottom:2px;">
                 <h3 class="section-title"><i data-lucide="code-2"></i> वेबसाइट / ब्लॉग Embed कोड</h3>
                 <button type="button" class="btn btn-sm" id="widgetBackBtn">वापस ऐप में</button>
               </div>
               <p style="font-size:0.82rem; color:var(--text-secondary);">
                 इस लाइव पंचांग विजेट को अपनी वेबसाइट या ब्लॉग में लगाने के लिए नीचे दिया गया HTML कोड कॉपी करें:
               </p>
               <textarea class="textarea-input" readonly style="font-family:monospace; font-size:0.8rem; min-height:76px;">${escapeHtml(iframeSnippet)}</textarea>
               <button type="button" class="btn btn-primary btn-sm" id="copyEmbedCodeBtn">
                 <i data-lucide="copy"></i> Iframe कोड कॉपी करें
               </button>
             </section>`
          : ''
      }
    </div>
  `;

  container.querySelector('#widgetBackBtn')?.addEventListener('click', () => navigate('tools'));
  container.querySelector('#copyEmbedCodeBtn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(iframeSnippet);
      showToast('Embed HTML कोड कॉपी किया गया!');
    } catch {
      showToast('कॉपी करने में त्रुटि हुई');
    }
  });
}