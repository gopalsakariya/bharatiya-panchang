import { getDayAstronomy, formatTimeIST, formatRange } from './astronomy.js';
import { formatDigits, formatGregorianFullHi, showToast } from './utils.js';

const CARD_PALETTES = {
  dark: {
    bgTop: '#191426',
    bgMid: '#241812',
    bgBot: '#0d111a',
    cardBg: 'rgba(255, 255, 255, 0.06)',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    accent: '#ff8f26',
    secondary: '#ffd54f',
    festivalBg: 'rgba(192, 132, 252, 0.16)',
    festivalText: '#e9d5ff',
    textMain: '#ffffff',
    textSub: '#cbd5e1',
    textMuted: '#94a3b8'
  },
  bhagwa: {
    bgTop: '#ff7043',
    bgMid: '#d84315',
    bgBot: '#7f1d1d',
    cardBg: 'rgba(255, 248, 235, 0.14)',
    cardBorder: 'rgba(255, 235, 200, 0.30)',
    accent: '#ffe082',
    secondary: '#ffffff',
    festivalBg: 'rgba(255, 248, 225, 0.20)',
    festivalText: '#fff8e1',
    textMain: '#ffffff',
    textSub: '#ffedd5',
    textMuted: '#fed7aa'
  },
  light: {
    bgTop: '#1e293b',
    bgMid: '#0f172a',
    bgBot: '#020617',
    cardBg: 'rgba(255, 255, 255, 0.07)',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    accent: '#fb923c',
    secondary: '#38bdf8',
    festivalBg: 'rgba(56, 189, 248, 0.15)',
    festivalText: '#e0f2fe',
    textMain: '#ffffff',
    textSub: '#cbd5e1',
    textMuted: '#94a3b8'
  }
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth, maxLines = 3) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Render a 1080x1350 PNG Blob for any Panchang row
 */
export async function generatePanchangCardBlob(
  row,
  { theme = 'dark', location, useDev = false, familyEvents = [] } = {}
) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Wait briefly for web fonts so Devanagari renders crisply
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts
    }
  }

  const p = CARD_PALETTES[theme] || CARD_PALETTES.dark;
  const lat = location?.lat ?? 23.0225;
  const lng = location?.lng ?? 72.5714;
  const cityLabel = location?.name || 'भारत';
  const astro = getDayAstronomy(row.isoDate, lat, lng);

  // 1. Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, p.bgTop);
  grad.addColorStop(0.55, p.bgMid);
  grad.addColorStop(1, p.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Ambient sun halo
  const halo = ctx.createRadialGradient(W - 140, 140, 20, W - 140, 140, 420);
  halo.addColorStop(0, 'rgba(255, 213, 79, 0.25)');
  halo.addColorStop(1, 'rgba(255, 213, 79, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // 3. Outer heritage border frame
  drawRoundRect(ctx, 36, 36, W - 72, H - 72, 36);
  ctx.strokeStyle = p.cardBorder;
  ctx.lineWidth = 3;
  ctx.stroke();

  // 4. Top header strip
  ctx.fillStyle = p.accent;
  ctx.font = '700 34px "Noto Sans Devanagari", sans-serif';
  ctx.fillText('॥ श्री गणेशाय नमः ॥', 84, 118);

  ctx.textAlign = 'right';
  ctx.fillStyle = p.textSub;
  ctx.font = '600 28px "Noto Sans Devanagari", sans-serif';
  ctx.fillText(`📍 ${cityLabel}`, W - 84, 118);
  ctx.textAlign = 'left';

  // Brand pill
  drawRoundRect(ctx, 84, 154, 330, 56, 28);
  ctx.fillStyle = p.cardBg;
  ctx.fill();
  ctx.strokeStyle = p.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = p.secondary;
  ctx.font = '700 28px "Noto Sans Devanagari", sans-serif';
  ctx.fillText('☀ भारतीय पंचांग', 114, 192);

  // 5. Main Title: Month • Tithi
  ctx.fillStyle = p.textMain;
  ctx.font = '700 84px "Tiro Devanagari Hindi", "Noto Sans Devanagari", serif';
  ctx.fillText(`${row.monthHi} • तिथि ${formatDigits(row.tithi, useDev)}`, 84, 326);

  // Gregorian Date
  ctx.fillStyle = p.textSub;
  ctx.font = '600 38px "Noto Sans Devanagari", sans-serif';
  ctx.fillText(formatGregorianFullHi(row.isoDate, row.weekday, useDev), 84, 392);

  // 6. Three Samvat / Ritu cards
  const topBoxes = [
    { label: 'विक्रम संवत', val: formatDigits(row.vikramYear, useDev) },
    { label: 'कलियुग वर्ष', val: formatDigits(row.kaliYuga, useDev) },
    { label: 'ऋतु', val: row.ritu || '—' }
  ];

  topBoxes.forEach((box, i) => {
    const bx = 84 + i * 310;
    const by = 448;
    const bw = 290;
    const bh = 136;
    drawRoundRect(ctx, bx, by, bw, bh, 22);
    ctx.fillStyle = p.cardBg;
    ctx.fill();
    ctx.strokeStyle = p.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = p.textMuted;
    ctx.font = '600 24px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(box.label, bx + 26, by + 48);

    ctx.fillStyle = p.textMain;
    ctx.font = '700 38px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(box.val, bx + 26, by + 104);
  });

  // 7. Astronomy & Muhurat 2x2 Grid
  const astroBoxes = [
    { label: 'सूर्योदय / सूर्यास्त', val: `${formatTimeIST(astro.sunrise, useDev)} • ${formatTimeIST(astro.sunset, useDev)}` },
    { label: 'चंद्रमा एवं पक्ष', val: `${astro.moon.emoji} ${astro.moon.nameHi} (${formatDigits(astro.moon.illumination, useDev)}%)` },
    { label: 'अभिजित मुहूर्त (शुभ)', val: astro.abhijit.isWednesday ? 'बुधवार (अभिजित त्याज्य)' : formatRange(astro.abhijit.start, astro.abhijit.end, useDev) },
    { label: 'राहुकाल (अशुभ)', val: formatRange(astro.rahuKaal.start, astro.rahuKaal.end, useDev) }
  ];

  astroBoxes.forEach((box, i) => {
    const col = i % 2;
    const rowIdx = Math.floor(i / 2);
    const bx = 84 + col * 466;
    const by = 620 + rowIdx * 154;
    const bw = 446;
    const bh = 134;

    drawRoundRect(ctx, bx, by, bw, bh, 22);
    ctx.fillStyle = p.cardBg;
    ctx.fill();
    ctx.strokeStyle = p.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = p.accent;
    ctx.font = '700 24px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(box.label, bx + 26, by + 48);

    ctx.fillStyle = p.textMain;
    ctx.font = '600 28px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(box.val, bx + 26, by + 100);
  });

  // 8. Festival / Family Tithi Highlight Box
  const highlightLines = [];
  if (row.hasFestival) highlightLines.push(`पर्व: ${row.combinedNotes}`);
  if (familyEvents.length > 0) {
    highlightLines.push(`परिवार तिथि: ${familyEvents.map((e) => e.title).join(', ')}`);
  }

  const boxY = 954;
  const boxH = 220;
  drawRoundRect(ctx, 84, boxY, W - 168, boxH, 26);
  ctx.fillStyle = highlightLines.length ? p.festivalBg : p.cardBg;
  ctx.fill();
  ctx.strokeStyle = p.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = p.secondary;
  ctx.font = '700 28px "Noto Sans Devanagari", sans-serif';
  ctx.fillText(highlightLines.length ? '✨ आज का विशेष महत्व' : '🕉️ शुभ दिन संदेश', 118, boxY + 52);

  ctx.fillStyle = highlightLines.length ? p.festivalText : p.textSub;
  ctx.font = '600 32px "Noto Sans Devanagari", sans-serif';
  const bodyText = highlightLines.length
    ? highlightLines.join('  |  ')
    : 'शुभमस्तु — आपका दिन मंगलमय, स्वस्थ एवं आनंदपूर्ण हो।';

  const wrapped = wrapText(ctx, bodyText, W - 236, 3);
  wrapped.forEach((line, idx) => {
    ctx.fillText(line, 118, boxY + 106 + idx * 44);
  });

  // 9. Footer branding
  ctx.fillStyle = p.textMuted;
  ctx.font = '600 24px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('Bharatiya Panchang Pro • सनातन कालगणना', 84, H - 82);

  ctx.textAlign = 'right';
  ctx.fillStyle = p.accent;
  ctx.fillText(row.isoDate, W - 84, H - 82);
  ctx.textAlign = 'left';

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 0.95));
}

export async function shareOrDownloadPanchangCard(row, options = {}) {
  try {
    showToast('पंचांग कार्ड तैयार हो रहा है...');
    const blob = await generatePanchangCardBlob(row, options);
    if (!blob) throw new Error('Canvas render failed');

    const fileName = `bharatiya-panchang-${row.isoDate}.png`;
    const file = new File([blob], fileName, { type: 'image/png' });

    // Direct WhatsApp / OS image share on mobile browsers that support File Share
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `भारतीय पंचांग — ${row.monthHi} तिथि ${row.tithi}`,
        text: `${row.monthHi} • तिथि ${row.tithi}${row.hasFestival ? ` (${row.combinedNotes})` : ''}`,
        files: [file]
      });
      return true;
    }

    // Desktop fallback: crisp PNG download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('व्हाट्सएप पंचांग कार्ड (PNG) डाउनलोड हुआ!');
    return true;
  } catch (err) {
    if (err?.name !== 'AbortError') {
      showToast('कार्ड बनाने में त्रुटि हुई');
    }
    return false;
  }
}