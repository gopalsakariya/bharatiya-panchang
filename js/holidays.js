// ==========================================================================
// PERPETUAL HOLIDAY, BANK HOLIDAY, GOVT HOLIDAY & GLOBAL OBSERVANCE ENGINE
// Calculates recurring dates across all years + deduplicates against CSV data
// ==========================================================================

const NAGER_CACHE_KEY = 'bp_nager_holidays_v1';

// Core fallback rules so first paint has zero async race condition
const CORE_FALLBACK_RULES = [
  {
    id: 'in-republic-day',
    type: 'fixed',
    month: 1,
    day: 26,
    category: 'nationalGovt',
    badges: ['राष्ट्रीय अवकाश', 'बैंक अवकाश', 'सरकारी अवकाश'],
    titleHi: 'गणतंत्र दिवस (Republic Day)',
    aliases: ['गणतंत्र दिवस', 'republic day', '26 january']
  },
  {
    id: 'in-independence-day',
    type: 'fixed',
    month: 8,
    day: 15,
    category: 'nationalGovt',
    badges: ['राष्ट्रीय अवकाश', 'बैंक अवकाश', 'सरकारी अवकाश'],
    titleHi: 'स्वतंत्रता दिवस (Independence Day)',
    aliases: ['स्वतंत्रता दिवस', 'independence day', '15 august']
  },
  {
    id: 'in-gandhi-jayanti',
    type: 'fixed',
    month: 10,
    day: 2,
    category: 'nationalGovt',
    badges: ['राष्ट्रीय अवकाश', 'बैंक अवकाश', 'सरकारी अवकाश'],
    titleHi: 'गांधी जयंती एवं लाल बहादुर शास्त्री जयंती',
    aliases: ['गांधी जयंती', 'gandhi jayanti', 'महात्मा गांधी']
  },
  {
    id: 'bank-2nd-sat',
    type: 'nth_weekday',
    month: 0,
    weekday: 6,
    nth: 2,
    category: 'bank',
    badges: ['बैंक अवकाश'],
    titleHi: 'द्वितीय शनिवार बैंक अवकाश (2nd Saturday Bank Holiday)',
    aliases: ['द्वितीय शनिवार', '2nd saturday']
  },
  {
    id: 'bank-4th-sat',
    type: 'nth_weekday',
    month: 0,
    weekday: 6,
    nth: 4,
    category: 'bank',
    badges: ['बैंक अवकाश'],
    titleHi: 'चतुर्थ शनिवार बैंक अवकाश (4th Saturday Bank Holiday)',
    aliases: ['चतुर्थ शनिवार', '4th saturday']
  }
];

let loadedRules = CORE_FALLBACK_RULES;
let rulesFetchStarted = false;

function toISODate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Calculate Nth weekday of a given month & year (e.g., 2nd Saturday, 3rd Sunday, Last Sunday)
 */
function getNthWeekdayOfMonth(year, month1to12, weekday0to6, nth) {
  const mIdx = month1to12 - 1;
  if (nth > 0) {
    const firstDow = new Date(year, mIdx, 1).getDay();
    const dayOffset = (weekday0to6 - firstDow + 7) % 7;
    const day = 1 + dayOffset + (nth - 1) * 7;
    const dt = new Date(year, mIdx, day);
    return dt.getMonth() === mIdx ? dt : null;
  }
  const lastDate = new Date(year, mIdx + 1, 0);
  const lastDow = lastDate.getDay();
  const diff = (lastDow - weekday0to6 + 7) % 7;
  return new Date(year, mIdx, lastDate.getDate() - diff);
}

/**
 * Anonymous Gregorian Computus Algorithm for Easter Sunday (any year)
 */
function getEasterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/**
 * Normalize text and check if an event already exists in the Sheet/CSV row
 */
function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[()[\].,:;–—\-/'"!?।॥]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isDuplicateHoliday(existingItems, candidateTitle, aliases = []) {
  const existingNorms = (existingItems || []).map(normalizeText).filter(Boolean);
  if (existingNorms.length === 0) return false;

  const needles = [candidateTitle, ...aliases]
    .map(normalizeText)
    .filter((n) => n.length >= 3);

  return existingNorms.some((ex) =>
    needles.some((needle) => ex.includes(needle) || needle.includes(ex))
  );
}

/**
 * Load local perpetual rules JSON once
 */
export async function ensureHolidayRulesLoaded(onLoaded) {
  if (rulesFetchStarted) return loadedRules;
  rulesFetchStarted = true;
  try {
    const res = await fetch('./data/holidays.json');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        loadedRules = data;
        if (onLoaded) onLoaded();
      }
    }
  } catch {
    // offline fallback uses CORE_FALLBACK_RULES
  }
  return loadedRules;
}

/**
 * Read cached Nager.Date public holidays from localStorage
 */
function readCachedApiHolidays() {
  try {
    const parsed = JSON.parse(localStorage.getItem(NAGER_CACHE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Fetch free, keyless Nager.Date Public Holidays for India (current & next year)
 */
export async function syncPublicHolidaysApi(yearsToFetch = [], onUpdated) {
  const cache = readCachedApiHolidays();
  let changed = false;

  for (const yr of yearsToFetch) {
    const yStr = String(yr);
    if (cache[yStr] && Date.now() - cache[yStr].ts < 15 * 86400000) continue;

    try {
      const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${yStr}/IN`);
      if (!res.ok) continue;
      const list = await res.json();
      if (Array.isArray(list) && list.length > 0) {
        cache[yStr] = {
          ts: Date.now(),
          items: list.map((h) => ({
            date: h.date,
            title: h.localName && h.localName !== h.name ? `${h.localName} (${h.name})` : h.name,
            name: h.name,
            localName: h.localName || ''
          }))
        };
        changed = true;
      }
    } catch {
      // ignore offline or rate limits; local perpetual engine handles everything
    }
  }

  if (changed) {
    try {
      localStorage.setItem(NAGER_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // ignore quota
    }
    if (onUpdated) onUpdated();
  }
}

/**
 * Expand all perpetual rules + cached API holidays across every year in `rows`
 * Deduplicates strictly against existing Google Sheet / CSV items
 */
export function enrichRowsWithPerpetualHolidays(rows, byDate, prefs = {}) {
  const enabledPrefs = {
    nationalGovt: prefs.nationalGovt !== false,
    bank: prefs.bank !== false,
    global: prefs.global !== false
  };

  if (!rows || rows.length === 0) return;

  // Collect all unique Gregorian years present in the dataset (e.g., 2025..2043)
  const yearsSet = new Set();
  rows.forEach((r) => {
    if (r.isoDate && r.isoDate.length >= 4) {
      yearsSet.add(Number(r.isoDate.slice(0, 4)));
    }
  });

  // Helper to attach a holiday rule to a target row without duplicating text
  const attachToRow = (row, rule) => {
    if (!row || !enabledPrefs[rule.category]) return;

    // Attach official badges (e.g. राष्ट्रीय अवकाश, बैंक अवकाश) even if text already came from CSV
    if (Array.isArray(rule.badges)) {
      rule.badges.forEach((b) => {
        if (!row.holidayBadges.includes(b)) row.holidayBadges.push(b);
      });
    }
    if (!row.holidayCategories.includes(rule.category)) {
      row.holidayCategories.push(rule.category);
    }

    // Only append title if it is NOT a duplicate of existing CSV/Sheet notes
    if (!isDuplicateHoliday(row.noteItems, rule.titleHi, rule.aliases || [])) {
      row.noteItems.push(rule.titleHi);
      row.combinedNotes = row.noteItems.join(', ');
      row.hasFestival = true;
    }
  };

  // 1. Evaluate Gregorian rules (fixed, nth_weekday, easter_offset) for every year
  yearsSet.forEach((yr) => {
    if (!yr || Number.isNaN(yr)) return;
    const easter = getEasterSunday(yr);

    loadedRules.forEach((rule) => {
      if (!enabledPrefs[rule.category]) return;

      if (rule.type === 'fixed') {
        const iso = `${yr}-${String(rule.month).padStart(2, '0')}-${String(rule.day).padStart(2, '0')}`;
        const row = byDate.get(iso);
        if (row) attachToRow(row, rule);
      } else if (rule.type === 'nth_weekday') {
        const targetMonths = rule.month === 0 ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [rule.month];
        targetMonths.forEach((m) => {
          const dt = getNthWeekdayOfMonth(yr, m, rule.weekday, rule.nth);
          if (dt) {
            const row = byDate.get(toISODate(dt));
            if (row) attachToRow(row, rule);
          }
        });
      } else if (rule.type === 'easter_offset') {
        const dt = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + (Number(rule.offsetDays) || 0));
        const row = byDate.get(toISODate(dt));
        if (row) attachToRow(row, rule);
      }
    });
  });

  // 2. Evaluate Hindu Panchang lunar rules across every Vikram Samvat year
  const lunarRules = loadedRules.filter((r) => r.type === 'hindu_lunar' && enabledPrefs[r.category]);
  if (lunarRules.length > 0) {
    rows.forEach((row) => {
      // Skip Adhik Maas for annual fixed-tithi holidays
      if (String(row.monthHi || '').startsWith('अधिक')) return;
      const baseMonth = String(row.monthHi || '').trim();
      const rowTithis = String(row.tithi || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      lunarRules.forEach((rule) => {
        if (rule.monthBase === baseMonth && rowTithis.includes(String(rule.tithi))) {
          attachToRow(row, rule);
        }
      });
    });
  }

  // 3. Merge any cached Nager.Date Public Holidays API items
  if (enabledPrefs.nationalGovt) {
    const apiCache = readCachedApiHolidays();
    Object.values(apiCache).forEach((entry) => {
      if (!Array.isArray(entry?.items)) return;
      entry.items.forEach((item) => {
        const row = byDate.get(item.date);
        if (!row) return;
        attachToRow(row, {
          category: 'nationalGovt',
          badges: ['सरकारी अवकाश'],
          titleHi: item.title,
          aliases: [item.name, item.localName].filter(Boolean)
        });
      });
    });
  }
}