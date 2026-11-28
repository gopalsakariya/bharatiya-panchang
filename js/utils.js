import { MONTH_TRANSLATIONS, MONTH_SHORT_HI, WEEKDAYS } from './config.js';

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

// Hindu Panchang day rolls over at 4:15 AM local time instead of 12:00 AM midnight
export const HINDU_DAY_START_HOUR = 4;
export const HINDU_DAY_START_MINUTE = 15;
const HINDU_DAY_OFFSET_MS = (HINDU_DAY_START_HOUR * 60 + HINDU_DAY_START_MINUTE) * 60 * 1000;

/**
 * Local YYYY-MM-DD date string where a new day begins at 4:15 AM local time
 */
export function getLocalTodayISO(now = new Date()) {
  const shifted = new Date(now.getTime() - HINDU_DAY_OFFSET_MS);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Milliseconds remaining until the next 4:15 AM local rollover
 */
export function getMsUntilNextHinduDay(now = new Date()) {
  const nextSwitch = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    HINDU_DAY_START_HOUR,
    HINDU_DAY_START_MINUTE,
    1,
    0
  );
  if (now >= nextSwitch) {
    nextSwitch.setDate(nextSwitch.getDate() + 1);
  }
  return Math.max(1000, nextSwitch.getTime() - now.getTime());
}

/**
 * Parse YYYY-MM-DD strictly in local time (avoids UTC off-by-one bugs)
 */
export function parseLocalISO(isoStr) {
  if (!isoStr) return null;
  const clean = String(isoStr).split('T')[0].trim();
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function normalizeISO(rawDate) {
  if (!rawDate) return '';
  return String(rawDate).split('T')[0].trim();
}

export function formatGregorianShort(isoStr, useDevanagari = false) {
  const dt = parseLocalISO(isoStr);
  if (!dt) return '';
  const day = dt.getDate();
  const mon = dt.toLocaleString('en-IN', { month: 'short' });
  const text = `${day} ${mon}`;
  return useDevanagari ? toDevanagariDigits(text) : text;
}

export function formatGregorianFullHi(isoStr, weekdayRaw = '', useDevanagari = false) {
  const dt = parseLocalISO(isoStr);
  if (!dt) return '';
  const day = dt.getDate();
  const monthHi = dt.toLocaleString('hi-IN', { month: 'long' });
  const year = dt.getFullYear();
  const wk = getWeekdayMeta(weekdayRaw);
  const text = `${day} ${monthHi} ${year}${wk ? ` (${wk.full})` : ''}`;
  return useDevanagari ? toDevanagariDigits(text) : text;
}

export function daysBetweenISO(fromISO, toISO) {
  const a = parseLocalISO(fromISO);
  const b = parseLocalISO(toISO);
  if (!a || !b) return null;
  const msPerDay = 86400000;
  return Math.round((b - a) / msPerDay);
}

export function toDevanagariDigits(value) {
  return String(value ?? '').replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)]);
}

export function formatDigits(value, useDevanagari = false) {
  const str = String(value ?? '');
  return useDevanagari ? toDevanagariDigits(str) : str;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function translateMonth(englishName) {
  if (!englishName) return '';
  let result = String(englishName).trim();
  for (const [eng, hin] of MONTH_TRANSLATIONS) {
    const regex = new RegExp(`\\b${eng}\\b`, 'gi');
    result = result.replace(regex, hin);
  }
  for (const [eng, hin] of MONTH_TRANSLATIONS) {
    if (result.toLowerCase().includes(eng.toLowerCase())) {
      result = result.replace(new RegExp(eng, 'gi'), hin);
    }
  }
  return result;
}

export function getShortHindiMonth(englishName) {
  const full = translateMonth(englishName);
  const isAdhik = full.includes('अधिक');
  for (const [key, shortLabel] of Object.entries(MONTH_SHORT_HI)) {
    if (full.includes(key)) {
      return isAdhik ? `अ. ${shortLabel}` : shortLabel;
    }
  }
  return full;
}

export function getWeekdayMeta(rawDay) {
  if (!rawDay) return null;
  const clean = String(rawDay).trim().toLowerCase();
  return WEEKDAYS.find((w) => clean.includes(w.key.toLowerCase())) || null;
}

export function getDayOffset(rawDay) {
  const meta = getWeekdayMeta(rawDay);
  if (!meta) return 0;
  return WEEKDAYS.findIndex((w) => w.key === meta.key);
}

export function splitNotes(noteStr) {
  if (!noteStr) return [];
  return String(noteStr)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Build Google Calendar all-day event URL safely in local time
 */
export function buildGoogleCalUrl(row) {
  const dt = parseLocalISO(row.isoDate);
  if (!dt) return '#';
  const next = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1);

  const fmt = (d) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  const title = row.combinedNotes || `${row.monthHi} - तिथि ${row.tithi}`;
  const details = `भारतीय पंचांग\nमाह: ${row.monthHi}\nतिथि: ${row.tithi}\nविक्रम संवत: ${row.vikramYear}\nऋतु: ${row.ritu || '-'}`;

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${fmt(dt)}/${fmt(next)}&details=${encodeURIComponent(details)}`;
}

/**
 * Generate & download a universal .ics file (works in Apple, Google & Outlook Calendar)
 */
export function downloadICS(row) {
  const dt = parseLocalISO(row.isoDate);
  if (!dt) return;
  const next = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1);
  const fmt = (d) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  const summary = (row.combinedNotes || `${row.monthHi} तिथि ${row.tithi}`).replace(/[\r\n]+/g, ' ');
  const desc = `माह: ${row.monthHi} | तिथि: ${row.tithi} | विक्रम संवत: ${row.vikramYear} | ऋतु: ${row.ritu || '-'}`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bharatiya Panchang Pro//HI',
    'BEGIN:VEVENT',
    `UID:bp-${row.isoDate}@panchang`,
    `DTSTART;VALUE=DATE:${fmt(dt)}`,
    `DTEND;VALUE=DATE:${fmt(next)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${desc}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `panchang-${row.isoDate}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Native Web Share with clipboard fallback
 */
export async function shareDayDetails(row) {
  const text = [
    `📅 भारतीय पंचांग — ${formatGregorianFullHi(row.isoDate, row.weekday)}`,
    `🌙 माह: ${row.monthHi} | तिथि: ${row.tithi}`,
    `🕉️ विक्रम संवत: ${row.vikramYear} | कलियुग: ${row.kaliYuga}`,
    row.ritu ? `🌤️ ऋतु: ${row.ritu}` : '',
    row.combinedNotes ? `✨ पर्व/विशेष: ${row.combinedNotes}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  if (navigator.share) {
    try {
      await navigator.share({ title: 'भारतीय पंचांग', text });
      return true;
    } catch {
      return false;
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    showToast('पंचांग विवरण कॉपी किया गया');
    return true;
  } catch {
    showToast('शेयर करने में त्रुटि हुई');
    return false;
  }
}

export function showToast(message, duration = 2600) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
    setTimeout(() => toast.remove(), 200);
  }, duration);
}

export function refreshIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons({ root });
  }
}