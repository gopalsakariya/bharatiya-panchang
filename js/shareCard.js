import { getDayAstronomy, formatTimeIST, formatRange } from './astronomy.js';
import { drawQrOnCanvas } from './qr.js';
import { escapeHtml, formatDigits, formatGregorianFullHi, showToast, refreshIcons } from './utils.js';

export const POSTER_FORMATS = {
  portrait: { id: 'portrait', label: 'पोर्ट्रेट (4:5)', width: 1080, height: 1350, ratioCss: '4 / 5' },
  square: { id: 'square', label: 'स्क्वायर (1:1)', width: 1080, height: 1080, ratioCss: '1 / 1' },
  story: { id: 'story', label: 'WhatsApp स्टेटस (9:16)', width: 1080, height: 1920, ratioCss: '9 / 16' }
};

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
    isoDate: row.isoDate,
    formatId: 'portrait', // portrait (4:5) | square (1:1) | story (9:16)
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

    logoBitmap: null,
    logoName: '',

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

    showPanchangAngaRow: true,
    panchangAngaText: `नक्षत्र: ${astro.nakshatra.nameHi} (पद ${formatDigits(astro.nakshatra.pada, useDev)}) • योग: ${astro.yoga.nameHi}`,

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

    showQrCode: true,
    qrUrl: `https://tithi.thegopal.com/#/today?date=${row.isoDate}`,

    showWatermark: true,
    watermarkText: 'tithi.thegopal.com',
    footerLeftText: `कलियुग ${formatDigits(row.kaliYuga, useDev)} • ${row.isoDate}`
  };
}

/**
 * Render the Poster Canvas across 4:5 (1080x1350), 1:1 (1080x1080), or 9:16 (1080x1920)
 */
export function renderPosterCanvas(canvas, state) {
  if (!canvas) return;
  const fmt = POSTER_FORMATS[state.formatId] || POSTER_FORMATS.portrait;
  const W = fmt.width;
  const H = fmt.height;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isSquare = fmt.id === 'square';
  const isStory = fmt.id === 'story';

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
  const halo = ctx.createRadialGradient(W - 140, 140, 20, W - 140, 140, 440);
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

  let cursorY = isStory ? 160 : isSquare ? 94 : 112;

  // 4. Optional Custom Deity / Organization Logo at Top Center
  if (state.logoBitmap) {
    const logoSize = isStory ? 136 : isSquare ? 88 : 108;
    const lx = (W - logoSize) / 2;
    const ly = cursorY - 24;
    ctx.save();
    drawRoundRect(ctx, lx, ly, logoSize, logoSize, 24);
    ctx.clip();
    ctx.drawImage(state.logoBitmap, lx, ly, logoSize, logoSize);
    ctx.restore();

    drawRoundRect(ctx, lx, ly, logoSize, logoSize, 24);
    ctx.strokeStyle = tpl.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    cursorY += logoSize + 24;
  }

  // 5. Invocation & Location Header
  if (state.showInvocation && state.invocationText) {
    ctx.fillStyle = state.accentColor;
    ctx.font = `${weight} ${Math.round(30 * scale)}px ${stack}`;
    ctx.fillText(state.invocationText, 84, cursorY);
  }

  if (state.showLocation && state.locationText) {
    ctx.textAlign = 'right';
    ctx.fillStyle = state.subTextColor;
    ctx.font = `600 ${Math.round(26 * scale)}px ${stack}`;
    ctx.fillText(state.locationText, W - 84, cursorY);
    ctx.textAlign = 'left';
  }

  if (state.showInvocation || state.showLocation) {
    cursorY += isSquare ? 34 : 42;
  }

  // 6. Brand Pill
  if (state.showBrandPill && state.brandText) {
    drawRoundRect(ctx, 84, cursorY, 330, 50, 25);
    ctx.fillStyle = tpl.cardBg;
    ctx.fill();
    ctx.strokeStyle = tpl.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = state.samvatColor;
    ctx.font = `${weight} ${Math.round(26 * scale)}px ${stack}`;
    ctx.fillText(state.brandText, 110, cursorY + 34);
    cursorY += isSquare ? 102 : 118;
  } else {
    cursorY += 46;
  }

  // 7. Row 1: Main Title (कार्तिक • तिथि २७)
  ctx.fillStyle = state.titleColor;
  const titleSize = Math.round((isSquare ? 58 : 66) * scale);
  ctx.font = `${weight} ${titleSize}px ${stack}`;
  const titleLines = wrapText(ctx, state.titleText, W - 168, 2);
  titleLines.forEach((line) => {
    ctx.fillText(line, 84, cursorY);
    cursorY += Math.round(titleSize * 1.16);
  });

  // 8. Row 2: Vikram Samvat & Kali Yuga
  if (state.showSamvatRow && state.samvatText) {
    ctx.fillStyle = state.samvatColor;
    const samvatSize = Math.round((isSquare ? 38 : 42) * scale);
    ctx.font = `${weight} ${samvatSize}px ${stack}`;
    const samvatLines = wrapText(ctx, state.samvatText, W - 168, 2);
    samvatLines.forEach((line) => {
      ctx.fillText(line, 84, cursorY);
      cursorY += Math.round(samvatSize * 1.22);
    });
  }

  // 9. Gregorian Date Row
  if (state.showDateRow && state.dateText) {
    cursorY += 2;
    ctx.fillStyle = state.subTextColor;
    ctx.font = `600 ${Math.round((isSquare ? 30 : 33) * scale)}px ${stack}`;
    ctx.fillText(state.dateText, 84, cursorY);
    cursorY += isSquare ? 34 : 40;
  }

  // 10. Nakshatra & Yoga Row
  if (state.showPanchangAngaRow && state.panchangAngaText) {
    ctx.fillStyle = state.accentColor;
    ctx.font = `600 ${Math.round((isSquare ? 26 : 29) * scale)}px ${stack}`;
    ctx.fillText(state.panchangAngaText, 84, cursorY);
    cursorY += isSquare ? 30 : 38;
  } else {
    cursorY += 12;
  }

  // 11. 2x2 Astronomy & Muhurat Grid
  if (state.showAstroGrid) {
    const astroBoxes = [
      { label: 'सूर्योदय / सूर्यास्त', val: state.sunriseSunsetText },
      { label: 'चंद्र कला एवं ऋतु', val: state.moonRituText },
      { label: 'अभिजित मुहूर्त (शुभ)', val: state.abhijitText },
      { label: 'राहुकाल (अशुभ)', val: state.rahuKaalText }
    ];

    const bh = isSquare ? 108 : isStory ? 146 : 126;
    const rowGap = isSquare ? 122 : isStory ? 166 : 142;

    astroBoxes.forEach((box, i) => {
      const col = i % 2;
      const rowIdx = Math.floor(i / 2);
      const bx = 84 + col * 466;
      const by = cursorY + rowIdx * rowGap;
      const bw = 446;

      drawRoundRect(ctx, bx, by, bw, bh, 20);
      ctx.fillStyle = tpl.cardBg;
      ctx.fill();
      ctx.strokeStyle = tpl.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = state.accentColor;
      ctx.font = `700 ${Math.round((isSquare ? 21 : 23) * scale)}px ${stack}`;
      ctx.fillText(box.label, bx + 22, by + (isSquare ? 38 : 42));

      ctx.fillStyle = state.titleColor;
      ctx.font = `600 ${Math.round((isSquare ? 23 : 25) * scale)}px ${stack}`;
      ctx.fillText(box.val, bx + 22, by + (isSquare ? 82 : 90));
    });

    cursorY += rowGap * 2 + 12;
  }

  // 12. Festival / Special Message Highlight Box
  const qrSize = state.showQrCode ? 116 : 0;
  const footerReserve = state.showQrCode ? 168 : isStory ? 140 : 114;

  if (state.showHighlightBox) {
    const maxBoxH = isStory ? 380 : isSquare ? 210 : 280;
    const availH = Math.max(150, Math.min(maxBoxH, H - footerReserve - cursorY));
    drawRoundRect(ctx, 84, cursorY, W - 168, availH, 24);
    ctx.fillStyle = tpl.festivalBg;
    ctx.fill();
    ctx.strokeStyle = tpl.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = state.samvatColor;
    ctx.font = `${weight} ${Math.round((isSquare ? 25 : 28) * scale)}px ${stack}`;
    ctx.fillText(state.highlightTitle, 112, cursorY + 44);

    ctx.fillStyle = state.titleColor;
    const bodySize = Math.round((isSquare ? 27 : 30) * scale);
    ctx.font = `600 ${bodySize}px ${stack}`;
    const wrapped = wrapText(ctx, state.highlightBody, W - 224, isSquare ? 3 : 4);
    wrapped.forEach((line, idx) => {
      ctx.fillText(line, 112, cursorY + 90 + idx * Math.round(bodySize * 1.35));
    });
  }

  // 13. Scannable QR Code + Bottom Footer & Editable Watermark (default: tithi.thegopal.com)
  const bottomY = H - (isStory ? 92 : 68);

  if (state.showQrCode) {
    const qrX = W - 84 - qrSize;
    const qrY = bottomY - qrSize + 14;
    drawQrOnCanvas(ctx, state.qrUrl || 'https://tithi.thegopal.com', qrX, qrY, qrSize, {
      fg: '#0f172a',
      bg: '#ffffff'
    });
  }

  const textRightLimit = state.showQrCode ? W - 84 - qrSize - 20 : W - 84;

  ctx.fillStyle = state.subTextColor;
  ctx.font = `600 23px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  if (state.footerLeftText) {
    ctx.fillText(state.footerLeftText, 84, bottomY);
  }

  if (state.showWatermark && state.watermarkText) {
    ctx.textAlign = 'right';
    ctx.fillStyle = state.accentColor;
    ctx.font = `700 27px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.fillText(state.watermarkText, textRightLimit, bottomY);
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
    <!-- 0. Poster Aspect Ratio Size -->
    <div class="poster-group">
      <div class="poster-group-title">०. पोस्टर आकार (Aspect Ratio)</div>
      <div class="chip-row" id="posterFormatChips">
        ${Object.values(POSTER_FORMATS)
          .map(
            (f) =>
              `<button type="button" class="chip ${state.formatId === f.id ? 'active' : ''}" data-fmt="${f.id}">${escapeHtml(f.label)}</button>`
          )
          .join('')}
      </div>
    </div>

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

    <!-- 2. Custom Deity / Organization Logo Upload -->
    <div class="poster-group">
      <div class="poster-group-title">२. देव चित्र / संस्था लोगो (वैकल्पिक)</div>
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <input type="file" id="posterLogoInput" accept="image/*" class="hidden">
        <button type="button" class="btn btn-sm btn-soft" id="posterLogoPickBtn">
          <i data-lucide="image-plus"></i> ${state.logoBitmap ? 'चित्र बदलें' : 'गैलरी से चित्र चुनें'}
        </button>
        ${
          state.logoBitmap
            ? `<button type="button" class="btn btn-sm" id="posterLogoClearBtn" style="color:var(--danger);">
                 <i data-lucide="trash-2"></i> हटाएँ
               </button>`
            : '<span style="font-size:0.78rem; color:var(--text-muted);">शीर्ष पर देव प्रतिमा या लोगो जोड़ें</span>'
        }
      </div>
    </div>

    <!-- 3. Typography & Font Styles -->
    <div class="poster-group">
      <div class="poster-group-title">३. फ़ॉन्ट स्टाइल व आकार</div>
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

    <!-- 4. Toggle & Edit Every Field -->
    <div class="poster-group">
      <div class="poster-group-title">४. सभी फ़ील्ड संपादित करें (चालू / बंद)</div>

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
            <input type="checkbox" data-toggle-key="showPanchangAngaRow" ${state.showPanchangAngaRow ? 'checked' : ''}>
            <span>नक्षत्र एवं नित्य योग</span>
          </label>
        </div>
        <input type="text" class="text-input" style="padding:8px 10px; font-size:0.88rem;" data-text-key="panchangAngaText" value="${escapeHtml(state.panchangAngaText)}">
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
            <input type="checkbox" data-toggle-key="showQrCode" ${state.showQrCode ? 'checked' : ''}>
            <span>स्कैन योग्य QR कोड (तिथि लिंक)</span>
          </label>
        </div>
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

export function bindPosterControlEvents(controlsEl, state, { onStateChange, onTemplateChange, onFormatChange }) {
  controlsEl.querySelectorAll('[data-fmt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!POSTER_FORMATS[btn.dataset.fmt]) return;
      state.formatId = btn.dataset.fmt;
      if (onFormatChange) onFormatChange(state.formatId);
      else if (onTemplateChange) onTemplateChange();
    });
  });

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

  const logoInput = controlsEl.querySelector('#posterLogoInput');
  controlsEl.querySelector('#posterLogoPickBtn')?.addEventListener('click', () => logoInput?.click());
  logoInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.logoBitmap = await createImageBitmap(file);
      state.logoName = file.name;
      if (onTemplateChange) onTemplateChange();
      showToast('चित्र पोस्टर में जोड़ा गया');
    } catch {
      showToast('चित्र लोड नहीं हो सका');
    }
  });

  controlsEl.querySelector('#posterLogoClearBtn')?.addEventListener('click', () => {
    state.logoBitmap = null;
    state.logoName = '';
    if (onTemplateChange) onTemplateChange();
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
 * - On Android / Mobile (<= 900px): opens dedicated full-page #/poster route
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
  const frame = canvas?.closest('.poster-canvas-frame');
  const controlsPane = document.getElementById('posterControlsPane');
  if (!modal || !canvas || !controlsPane) return;

  let state = createDefaultPosterState(row, options);

  const syncFrameRatio = () => {
    const fmt = POSTER_FORMATS[state.formatId] || POSTER_FORMATS.portrait;
    if (frame) {
      frame.style.aspectRatio = fmt.ratioCss;
      frame.style.maxWidth = fmt.id === 'story' ? '250px' : '340px';
    }
  };

  const redraw = () => {
    try {
      syncFrameRatio();
      renderPosterCanvas(canvas, state);
    } catch (err) {
      console.error('Poster render error:', err);
    }
  };

  const renderControls = () => {
    controlsPane.innerHTML = renderPosterControls(state);
    bindPosterControlEvents(controlsPane, state, {
      onStateChange: redraw,
      onFormatChange: () => {
        renderControls();
        redraw();
      },
      onTemplateChange: () => {
        renderControls();
        redraw();
      }
    });
    refreshIcons(controlsPane);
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
      a.download = `panchang-${state.formatId}-${row.isoDate}.png`;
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
        const fileName = `panchang-${state.formatId}-${row.isoDate}.png`;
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