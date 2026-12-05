import { getDayAstronomy, formatTimeIST, formatRange } from './astronomy.js';
import { escapeHtml, formatDigits, formatGregorianFullHi, showToast, refreshIcons } from './utils.js';

export const POSTER_TEMPLATES = {
  dark: {
    id: 'dark',
    label: 'ऑब्सीडियन डार्क',
    bgTop: '#191426',
    bgMid: '#241812',
    bgBot: '#0d111a',
    cardBg: 'rgba(255, 255, 255, 0.06)',
    cardBorder: 'rgba(255, 255, 255, 0.16)',
    accent: '#ff8f26',
    secondary: '#ffd54f',
    festivalBg: 'rgba(192, 132, 252, 0.18)',
    festivalText: '#f3e8ff',
    textMain: '#ffffff',
    textSub: '#cbd5e1'
  },
  bhagwa: {
    id: 'bhagwa',
    label: 'भगवा केसरिया',
    bgTop: '#ff7043',
    bgMid: '#d84315',
    bgBot: '#7f1d1d',
    cardBg: 'rgba(255, 248, 235, 0.15)',
    cardBorder: 'rgba(255, 235, 200, 0.32)',
    accent: '#ffe082',
    secondary: '#ffffff',
    festivalBg: 'rgba(255, 248, 225, 0.22)',
    festivalText: '#fff8e1',
    textMain: '#ffffff',
    textSub: '#ffedd5'
  },
  royal: {
    id: 'royal',
    label: 'रॉयल स्वर्ण',
    bgTop: '#1c1917',
    bgMid: '#422006',
    bgBot: '#0c0a09',
    cardBg: 'rgba(251, 191, 36, 0.08)',
    cardBorder: 'rgba(251, 191, 36, 0.34)',
    accent: '#fbbf24',
    secondary: '#fde68a',
    festivalBg: 'rgba(251, 191, 36, 0.16)',
    festivalText: '#fef3c7',
    textMain: '#fffbeb',
    textSub: '#fde68a'
  },
  maroon: {
    id: 'maroon',
    label: 'मंदिर मरून',
    bgTop: '#4c0519',
    bgMid: '#881337',
    bgBot: '#2a0410',
    cardBg: 'rgba(255, 241, 242, 0.10)',
    cardBorder: 'rgba(253, 224, 71, 0.30)',
    accent: '#fde047',
    secondary: '#fed7aa',
    festivalBg: 'rgba(253, 224, 71, 0.16)',
    festivalText: '#fef9c3',
    textMain: '#ffffff',
    textSub: '#ffe4e6'
  },
  light: {
    id: 'light',
    label: 'क्लासिक लाइट',
    bgTop: '#fffbeb',
    bgMid: '#fef3c7',
    bgBot: '#fde68a',
    cardBg: 'rgba(255, 255, 255, 0.78)',
    cardBorder: 'rgba(180, 83, 9, 0.26)',
    accent: '#c2410c',
    secondary: '#9a3412',
    festivalBg: 'rgba(234, 88, 12, 0.12)',
    festivalText: '#7c2d12',
    textMain: '#1c1917',
    textSub: '#44403c'
  }
};

export const FONT_FAMILIES = [
  { id: 'serif', label: 'पारंपरिक देवनागरी (Tiro)', stack: '"Tiro Devanagari Hindi", "Noto Sans Devanagari", serif' },
  { id: 'sans', label: 'आधुनिक देवनागरी (Noto Sans)', stack: '"Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif' },
  { id: 'modern', label: 'जियोमेट्रिक (Jakarta + Noto)', stack: '"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif' }
];

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth, maxLines = 4) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
}

/**
 * Create default editable poster configuration for any Panchang row
 */
export function createDefaultPosterState(
  row,
  { theme = 'dark', location, useDev = false, familyEvents = [], focusFestival = false } = {}
) {
  const tplKey = POSTER_TEMPLATES[theme] ? theme : 'dark';
  const tpl = POSTER_TEMPLATES[tplKey];
  const lat = location?.lat ?? 23.0225;
  const lng = location?.lng ?? 72.5714;
  const cityLabel = location?.name || 'भारत';
  const astro = getDayAstronomy(row.isoDate, lat, lng);

  const highlightLines = [];
  if (row.hasFestival) highlightLines.push(row.combinedNotes);
  if (familyEvents.length > 0) {
    highlightLines.push(`परिवार तिथि: ${familyEvents.map((e) => e.title).join(', ')}`);
  }

  return {
    templateId: tplKey,
    bgTop: tpl.bgTop,
    bgMid: tpl.bgMid,
    bgBot: tpl.bgBot,
    accentColor: tpl.accent,
    titleColor: tpl.textMain,
    samvatColor: tpl.secondary,
    subTextColor: tpl.textSub,

    fontStyle: 'serif',
    fontWeight: '700',
    fontScale: 100,
    showBorderFrame: true,

    showInvocation: true,
    invocationText: '॥ श्री गणेशाय नमः ॥',

    showLocation: true,
    locationText: `📍 ${cityLabel}`,

    showBrandPill: true,
    brandText: '☀ भारतीय पंचांग',

    titleText:
      focusFestival && row.hasFestival
        ? row.noteItems[0]
        : `${row.monthHi} • तिथि ${formatDigits(row.tithi, useDev)}`,

    showSamvatRow: true,
    samvatText:
      focusFestival && row.hasFestival
        ? `${row.monthHi} • तिथि ${formatDigits(row.tithi, useDev)} | विक्रम संवत ${formatDigits(row.vikramYear, useDev)}`
        : `विक्रम संवत ${formatDigits(row.vikramYear, useDev)} • कलियुग वर्ष ${formatDigits(row.kaliYuga, useDev)}`,

    showDateRow: true,
    dateText: formatGregorianFullHi(row.isoDate, row.weekday, useDev),

    showAstroGrid: true,
    sunriseSunsetText: `${formatTimeIST(astro.sunrise, useDev)} • ${formatTimeIST(astro.sunset, useDev)}`,
    moonRituText: `${astro.moon.emoji} ${astro.moon.nameHi} (${formatDigits(astro.moon.illumination, useDev)}%) • ${row.ritu || '—'}`,
    abhijitText: astro.abhijit.isWednesday
      ? 'बुधवार (अभिजित त्याज्य)'
      : formatRange(astro.abhijit.start, astro.abhijit.end, useDev),
    rahuKaalText: formatRange(astro.rahuKaal.start, astro.rahuKaal.end, useDev),

    showHighlightBox: true,
    highlightTitle: highlightLines.length ? '✨ विशेष पर्व एवं विवरण' : '🕉️ शुभ दिन संदेश',
    highlightBody: highlightLines.length
      ? highlightLines.join('\n')
      : 'शुभमस्तु — आपका दिन मंगलमय, स्वस्थ एवं आनंदपूर्ण हो।',

    showWatermark: true,
    watermarkText: 'tithi.thegopal.com',
    footerLeftText: `कलियुग ${formatDigits(row.kaliYuga, useDev)} • ${row.isoDate}`
  };
}

/**
 * Render the 1080x1350 Poster Canvas from state
 */
export function renderPosterCanvas(canvas, state) {
  if (!canvas) return;
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const tpl = POSTER_TEMPLATES[state.templateId] || POSTER_TEMPLATES.dark;
  const fontObj = FONT_FAMILIES.find((f) => f.id === state.fontStyle) || FONT_FAMILIES[0];
  const stack = fontObj.stack;
  const weight = state.fontWeight || '700';
  const scale = (Number(state.fontScale) || 100) / 100;

  // 1. Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, state.bgTop);
  grad.addColorStop(0.55, state.bgMid);
  grad.addColorStop(1, state.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Ambient halo
  const halo = ctx.createRadialGradient(W - 140, 140, 20, W - 140, 140, 420);
  halo.addColorStop(0, 'rgba(255, 213, 79, 0.22)');
  halo.addColorStop(1, 'rgba(255, 213, 79, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // 3. Outer heritage frame
  if (state.showBorderFrame) {
    drawRoundRect(ctx, 36, 36, W - 72, H - 72, 34);
    ctx.strokeStyle = tpl.cardBorder;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  let cursorY = 114;

  // 4. Invocation & Location Header
  if (state.showInvocation && state.invocationText) {
    ctx.fillStyle = state.accentColor;
    ctx.font = `${weight} ${Math.round(32 * scale)}px ${stack}`;
    ctx.fillText(state.invocationText, 84, cursorY);
  }

  if (state.showLocation && state.locationText) {
    ctx.textAlign = 'right';
    ctx.fillStyle = state.subTextColor;
    ctx.font = `600 ${Math.round(28 * scale)}px ${stack}`;
    ctx.fillText(state.locationText, W - 84, cursorY);
    ctx.textAlign = 'left';
  }

  if (state.showInvocation || state.showLocation) {
    cursorY += 44;
  }

  // 5. Brand Pill
  if (state.showBrandPill && state.brandText) {
    drawRoundRect(ctx, 84, cursorY, 340, 54, 27);
    ctx.fillStyle = tpl.cardBg;
    ctx.fill();
    ctx.strokeStyle = tpl.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = state.samvatColor;
    ctx.font = `${weight} ${Math.round(27 * scale)}px ${stack}`;
    ctx.fillText(state.brandText, 112, cursorY + 37);
    cursorY += 126;
  } else {
    cursorY += 54;
  }

  // 6. Row 1: Main Title
  ctx.fillStyle = state.titleColor;
  const titleSize = Math.round(68 * scale);
  ctx.font = `${weight} ${titleSize}px ${stack}`;
  const titleLines = wrapText(ctx, state.titleText, W - 168, 2);
  titleLines.forEach((line) => {
    ctx.fillText(line, 84, cursorY);
    cursorY += Math.round(titleSize * 1.18);
  });

  // 7. Row 2: Vikram Samvat & Kali Yuga
  if (state.showSamvatRow && state.samvatText) {
    ctx.fillStyle = state.samvatColor;
    const samvatSize = Math.round(44 * scale);
    ctx.font = `${weight} ${samvatSize}px ${stack}`;
    const samvatLines = wrapText(ctx, state.samvatText, W - 168, 2);
    samvatLines.forEach((line) => {
      ctx.fillText(line, 84, cursorY);
      cursorY += Math.round(samvatSize * 1.24);
    });
  }

  // 8. Gregorian Date Row
  if (state.showDateRow && state.dateText) {
    cursorY += 4;
    ctx.fillStyle = state.subTextColor;
    ctx.font = `600 ${Math.round(34 * scale)}px ${stack}`;
    ctx.fillText(state.dateText, 84, cursorY);
    cursorY += 42;
  } else {
    cursorY += 16;
  }

  // 9. 2x2 Astronomy & Muhurat Grid
  if (state.showAstroGrid) {
    const astroBoxes = [
      { label: 'सूर्योदय / सूर्यास्त', val: state.sunriseSunsetText },
      { label: 'चंद्र कला एवं ऋतु', val: state.moonRituText },
      { label: 'अभिजित मुहूर्त (शुभ)', val: state.abhijitText },
      { label: 'राहुकाल (अशुभ)', val: state.rahuKaalText }
    ];

    astroBoxes.forEach((box, i) => {
      const col = i % 2;
      const rowIdx = Math.floor(i / 2);
      const bx = 84 + col * 466;
      const by = cursorY + rowIdx * 148;
      const bw = 446;
      const bh = 130;

      drawRoundRect(ctx, bx, by, bw, bh, 22);
      ctx.fillStyle = tpl.cardBg;
      ctx.fill();
      ctx.strokeStyle = tpl.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = state.accentColor;
      ctx.font = `700 ${Math.round(23 * scale)}px ${stack}`;
      ctx.fillText(box.label, bx + 24, by + 44);

      ctx.fillStyle = state.titleColor;
      ctx.font = `600 ${Math.round(25 * scale)}px ${stack}`;
      ctx.fillText(box.val, bx + 24, by + 94);
    });

    cursorY += 314;
  }

  // 10. Festival / Special Message Highlight Box
  if (state.showHighlightBox) {
    const footerReserve = 128;
    const boxH = Math.max(190, H - footerReserve - cursorY);
    drawRoundRect(ctx, 84, cursorY, W - 168, boxH, 26);
    ctx.fillStyle = tpl.festivalBg;
    ctx.fill();
    ctx.strokeStyle = tpl.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = state.samvatColor;
    ctx.font = `${weight} ${Math.round(28 * scale)}px ${stack}`;
    ctx.fillText(state.highlightTitle, 116, cursorY + 48);

    ctx.fillStyle = state.titleColor;
    const bodySize = Math.round(31 * scale);
    ctx.font = `600 ${bodySize}px ${stack}`;
    const wrapped = wrapText(ctx, state.highlightBody, W - 232, 4);
    wrapped.forEach((line, idx) => {
      ctx.fillText(line, 116, cursorY + 98 + idx * Math.round(bodySize * 1.38));
    });
  }

  // 11. Bottom Footer & Editable Watermark (default: tithi.thegopal.com)
  ctx.fillStyle = state.subTextColor;
  ctx.font = `600 24px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  if (state.footerLeftText) {
    ctx.fillText(state.footerLeftText, 84, H - 76);
  }

  if (state.showWatermark && state.watermarkText) {
    ctx.textAlign = 'right';
    ctx.fillStyle = state.accentColor;
    ctx.font = `700 28px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.fillText(state.watermarkText, W - 84, H - 76);
    ctx.textAlign = 'left';
  }
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 0.96));
}

/**
 * Shared HTML generator for all Poster customization controls
 */
export function renderPosterControls(state) {
  return `
    <!-- 1. Template Theme Presets -->
    <div class="poster-group">
      <div class="poster-group-title">१. पोस्टर टेम्पलेट थीम</div>
      <div class="chip-row" id="posterTemplateChips">
        ${Object.values(POSTER_TEMPLATES)
          .map(
            (t) =>
              `<button type="button" class="chip ${state.templateId === t.id ? 'active' : ''}" data-tpl="${t.id}">${escapeHtml(t.label)}</button>`
          )
          .join('')}
      </div>

      <div class="poster-color-grid">
        <label class="poster-color-item">
          <input type="color" data-color-key="bgTop" value="${escapeHtml(state.bgTop)}">
          <span>पृष्ठभूमि १</span>
        </label>
        <label class="poster-color-item">
          <input type="color" data-color-key="bgMid" value="${escapeHtml(state.bgMid)}">
          <span>पृष्ठभूमि २</span>
        </label>
        <label class="poster-color-item">
          <input type="color" data-color-key="accentColor" value="${escapeHtml(state.accentColor)}">
          <span>मुख्य रंग</span>
        </label>
        <label class="poster-color-item">
          <input type="color" data-color-key="titleColor" value="${escapeHtml(state.titleColor)}">
          <span>टेक्स्ट रंग</span>
        </label>
      </div>
    </div>

    <!-- 2. Typography & Font Styles -->
    <div class="poster-group">
      <div class="poster-group-title">२. फ़ॉन्ट स्टाइल व आकार</div>
      <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:8px;">
        <select id="posterFontSelect" class="select-input" style="padding:8px 10px; font-size:0.86rem;">
          ${FONT_FAMILIES.map(
            (f) => `<option value="${f.id}" ${state.fontStyle === f.id ? 'selected' : ''}>${escapeHtml(f.label)}</option>`
          ).join('')}
        </select>
        <select id="posterWeightSelect" class="select-input" style="padding:8px 10px; font-size:0.86rem;">
          <option value="500" ${state.fontWeight === '500' ? 'selected' : ''}>सामान्य (Medium)</option>
          <option value="700" ${state.fontWeight === '700' ? 'selected' : ''}>बोल्ड (Bold)</option>
          <option value="800" ${state.fontWeight === '800' ? 'selected' : ''}>अति बोल्ड (Heavy)</option>
        </select>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
        <span style="font-size:0.82rem; font-weight:700; color:var(--text-secondary);">फ़ॉन्ट साइज़: <strong id="posterScaleVal">${state.fontScale}%</strong></span>
        <input type="range" id="posterScaleRange" min="80" max="122" value="${state.fontScale}" style="flex:1; accent-color:var(--accent);">
        <label class="poster-switch" style="font-size:0.8rem;">
          <input type="checkbox" data-toggle-key="showBorderFrame" ${state.showBorderFrame ? 'checked' : ''}>
          <span>बॉर्डर</span>
        </label>
      </div>
    </div>

    <!-- 3. Toggle & Edit Every Field -->
    <div class="poster-group">
      <div class="poster-group-title">३. सभी फ़ील्ड संपादित करें (चालू / बंद)</div>

      <div class="poster-field-row">
        <div class="poster-toggle-head">
          <label class="poster-switch">
            <input type="checkbox" data-toggle-key="showInvocation" ${state.showInvocation ? 'checked' : ''}>
            <span>मंगल वाक्य (शीर्ष)</span>
          </label>
        </div>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.88rem;" data-text-key="invocationText" value="${escapeHtml(state.invocationText)}">
      </div>

      <div class="poster-field-row">
        <div class="poster-toggle-head">
          <label class="poster-switch">
            <input type="checkbox" data-toggle-key="showLocation" ${state.showLocation ? 'checked' : ''}>
            <span>शहर / स्थान</span>
          </label>
        </div>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.88rem;" data-text-key="locationText" value="${escapeHtml(state.locationText)}">
      </div>

      <div class="poster-field-row">
        <span style="font-size:0.84rem; font-weight:700;">मुख्य शीर्षक (पंक्ति १)</span>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.92rem;" data-text-key="titleText" value="${escapeHtml(state.titleText)}">
      </div>

      <div class="poster-field-row">
        <div class="poster-toggle-head">
          <label class="poster-switch">
            <input type="checkbox" data-toggle-key="showSamvatRow" ${state.showSamvatRow ? 'checked' : ''}>
            <span>विक्रम व कलियुग संवत (पंक्ति २)</span>
          </label>
        </div>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.88rem;" data-text-key="samvatText" value="${escapeHtml(state.samvatText)}">
      </div>

      <div class="poster-field-row">
        <div class="poster-toggle-head">
          <label class="poster-switch">
            <input type="checkbox" data-toggle-key="showDateRow" ${state.showDateRow ? 'checked' : ''}>
            <span>अंग्रेजी दिनांक व वार</span>
          </label>
        </div>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.88rem;" data-text-key="dateText" value="${escapeHtml(state.dateText)}">
      </div>

      <div class="poster-field-row">
        <div class="poster-toggle-head">
          <label class="poster-switch">
            <input type="checkbox" data-toggle-key="showAstroGrid" ${state.showAstroGrid ? 'checked' : ''}>
            <span>सूर्योदय, चंद्रमा, अभिजित व राहुकाल बॉक्स</span>
          </label>
        </div>
      </div>

      <div class="poster-field-row">
        <div class="poster-toggle-head">
          <label class="poster-switch">
            <input type="checkbox" data-toggle-key="showHighlightBox" ${state.showHighlightBox ? 'checked' : ''}>
            <span>पर्व / विशेष संदेश बॉक्स</span>
          </label>
        </div>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.86rem;" data-text-key="highlightTitle" value="${escapeHtml(state.highlightTitle)}">
        <textarea class="textarea-input" style="min-height:64px; font-size:0.88rem;" data-text-key="highlightBody">${escapeHtml(state.highlightBody)}</textarea>
      </div>

      <div class="poster-field-row">
        <div class="poster-toggle-head">
          <label class="poster-switch">
            <input type="checkbox" data-toggle-key="showWatermark" ${state.showWatermark ? 'checked' : ''}>
            <span>नीचे का वॉटरमार्क (Watermark)</span>
          </label>
        </div>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.88rem;" data-text-key="watermarkText" value="${escapeHtml(state.watermarkText)}">
      </div>
    </div>
  `;
}

export function bindPosterControlEvents(controlsEl, state, { onStateChange, onTemplateChange }) {
  controlsEl.querySelectorAll('[data-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = POSTER_TEMPLATES[btn.dataset.tpl];
      if (!tpl) return;
      state.templateId = tpl.id;
      state.bgTop = tpl.bgTop;
      state.bgMid = tpl.bgMid;
      state.bgBot = tpl.bgBot;
      state.accentColor = tpl.accent;
      state.titleColor = tpl.textMain;
      state.samvatColor = tpl.secondary;
      state.subTextColor = tpl.textSub;
      if (onTemplateChange) onTemplateChange();
    });
  });

  controlsEl.querySelectorAll('[data-color-key]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      state[inp.dataset.colorKey] = e.target.value;
      onStateChange();
    });
  });

  controlsEl.querySelector('#posterFontSelect')?.addEventListener('change', (e) => {
    state.fontStyle = e.target.value;
    onStateChange();
  });

  controlsEl.querySelector('#posterWeightSelect')?.addEventListener('change', (e) => {
    state.fontWeight = e.target.value;
    onStateChange();
  });

  const scaleVal = controlsEl.querySelector('#posterScaleVal');
  controlsEl.querySelector('#posterScaleRange')?.addEventListener('input', (e) => {
    state.fontScale = Number(e.target.value);
    if (scaleVal) scaleVal.textContent = `${state.fontScale}%`;
    onStateChange();
  });

  controlsEl.querySelectorAll('[data-toggle-key]').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      state[chk.dataset.toggleKey] = e.target.checked;
      onStateChange();
    });
  });

  controlsEl.querySelectorAll('[data-text-key]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      state[inp.dataset.textKey] = e.target.value;
      onStateChange();
    });
  });
}

/**
 * Open Poster Studio:
 * - On Android / Mobile (<= 900px): opens dedicated full-page #/poster route with Back button & smooth page scroll
 * - On Desktop (> 900px): opens side-by-side #posterModal dialog
 */
export function openPosterEditor(row, options = {}) {
  if (!row) return;

  if (window.innerWidth <= 900) {
    const query = `date=${encodeURIComponent(row.isoDate)}${options.focusFestival ? '&fest=1' : ''}`;
    window.location.hash = `#/poster?${query}`;
    return;
  }

  const modal = document.getElementById('posterModal');
  const canvas = document.getElementById('posterPreviewCanvas');
  const controlsPane = document.getElementById('posterControlsPane');
  if (!modal || !canvas || !controlsPane) return;

  let state = createDefaultPosterState(row, options);

  const redraw = () => {
    try {
      renderPosterCanvas(canvas, state);
    } catch (err) {
      console.error('Poster render error:', err);
    }
  };

  const renderControls = () => {
    controlsPane.innerHTML = renderPosterControls(state);
    bindPosterControlEvents(controlsPane, state, {
      onStateChange: redraw,
      onTemplateChange: () => {
        renderControls();
        redraw();
      }
    });
  };

  renderControls();
  redraw();

  const resetBtn = document.getElementById('posterResetBtn');
  if (resetBtn) {
    resetBtn.onclick = () => {
      state = createDefaultPosterState(row, options);
      renderControls();
      redraw();
      showToast('पोस्टर डिफ़ॉल्ट सेटिंग पर रीसेट हुआ');
    };
  }

  const downloadBtn = document.getElementById('posterDownloadBtn');
  if (downloadBtn) {
    downloadBtn.onclick = async () => {
      const blob = await canvasToPngBlob(canvas);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `panchang-poster-${row.isoDate}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('WhatsApp पोस्टर (PNG) डाउनलोड हुआ!');
    };
  }

  const shareBtn = document.getElementById('posterShareBtn');
  if (shareBtn) {
    shareBtn.onclick = async () => {
      try {
        const blob = await canvasToPngBlob(canvas);
        if (!blob) return;
        const fileName = `panchang-poster-${row.isoDate}.png`;
        const file = new File([blob], fileName, { type: 'image/png' });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: state.titleText,
            text: `${state.titleText}\n${state.samvatText}\n${state.watermarkText}`,
            files: [file]
          });
          return;
        }

        downloadBtn?.click();
      } catch (err) {
        if (err?.name !== 'AbortError') {
          showToast('शेयर करने में त्रुटि हुई');
        }
      }
    };
  }

  const closeBtn = document.getElementById('posterCloseBtn');
  if (closeBtn) closeBtn.onclick = () => modal.close();
  modal.onclick = (e) => {
    if (e.target === modal) modal.close();
  };

  refreshIcons(modal);
  if (!modal.open) modal.showModal();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (modal.open) redraw();
    }).catch(() => {});
  }
}

export function shareOrDownloadPanchangCard(row, options = {}) {
  return openPosterEditor(row, options);
}