import { parseLocalISO, formatDigits } from './utils.js';

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;
const SYNODIC_MONTH = 29.53058867;
const KNOWN_NEW_MOON_JD = 2451550.25972;

// Choghadiya definitions
const CHOGHADIYA_META = {
  amrit: { key: 'amrit', hi: 'अमृत', en: 'Amrit', quality: 'best', desc: 'सर्वोत्तम (सभी शुभ कार्य)' },
  shubh: { key: 'shubh', hi: 'शुभ', en: 'Shubh', quality: 'good', desc: 'उत्तम (धार्मिक व मांगलिक)' },
  labh:  { key: 'labh',  hi: 'लाभ', en: 'Labh',  quality: 'good', desc: 'लाभदायक (व्यापार व शिक्षा)' },
  char:  { key: 'char',  hi: 'चर',  en: 'Char',  quality: 'neutral', desc: 'सामान्य (यात्रा हेतु श्रेष्ठ)' },
  udveg: { key: 'udveg', hi: 'उद्वेग', en: 'Udveg', quality: 'bad', desc: 'अशुभ (सरकारी कार्य हेतु ठीक)' },
  kaal:  { key: 'kaal',  hi: 'काल', en: 'Kaal',  quality: 'bad', desc: 'त्याज्य (शुभ कार्य न करें)' },
  rog:   { key: 'rog',   hi: 'रोग', en: 'Rog',   quality: 'bad', desc: 'अशुभ (नया कार्य टालें)' }
};

const DAY_CYCLE = ['udveg', 'char', 'labh', 'amrit', 'kaal', 'shubh', 'rog'];
const DAY_START_IDX = [0, 3, 6, 2, 5, 1, 4]; // Sun..Sat

const NIGHT_CYCLE = ['shubh', 'amrit', 'char', 'rog', 'kaal', 'labh', 'udveg'];
const NIGHT_START_IDX = [0, 2, 4, 6, 1, 3, 5]; // Sun..Sat

// 0-indexed 1/8th daytime slots for Sun..Sat
const RAHU_SLOT = [7, 1, 6, 4, 5, 3, 2];
const YAMA_SLOT = [4, 3, 2, 1, 0, 6, 5];
const GULIKA_SLOT = [6, 5, 4, 3, 2, 1, 0];

function toJulian(date) {
  return date.valueOf() / DAY_MS - 0.5 + J1970;
}

function fromJulian(j) {
  return new Date((j + 0.5 - J1970) * DAY_MS);
}

function toDays(date) {
  return toJulian(date) - J2000;
}

function solarMeanAnomaly(d) {
  return RAD * (357.5291 + 0.98560028 * d);
}

function eclipticLongitude(M) {
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const P = RAD * 102.9372;
  return M + C + P + Math.PI;
}

function sunDeclination(L) {
  return Math.asin(Math.sin(OBLIQUITY) * Math.sin(L));
}

function julianCycle(d, lw) {
  return Math.round(d - 0.0009 - lw / (2 * Math.PI));
}

function approxTransit(Ht, lw, n) {
  return 0.0009 + (Ht + lw) / (2 * Math.PI) + n;
}

function solarTransitJ(ds, M, L) {
  return J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
}

function hourAngle(h, phi, dec) {
  const cosH = (Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  return Math.acos(Math.max(-1, Math.min(1, cosH)));
}

/**
 * Compute Sunrise, Sunset, Solar Noon for a local Date & coordinates
 */
export function getSunTimes(localDate, lat, lng) {
  const noon = new Date(localDate.getFullYear(), localDate.getMonth(), localDate.getDate(), 12, 0, 0);
  const lw = RAD * -lng;
  const phi = RAD * lat;

  const d = toDays(noon);
  const n = julianCycle(d, lw);
  const ds = approxTransit(0, lw, n);
  const M = solarMeanAnomaly(ds);
  const L = eclipticLongitude(M);
  const dec = sunDeclination(L);

  const jNoon = solarTransitJ(ds, M, L);
  const w = hourAngle(-0.833 * RAD, phi, dec);
  const a = approxTransit(w, lw, n);
  const jSet = solarTransitJ(a, M, L);
  const jRise = jNoon - (jSet - jNoon);

  return {
    sunrise: fromJulian(jRise),
    sunset: fromJulian(jSet),
    solarNoon: fromJulian(jNoon)
  };
}

/**
 * Compute Moon phase, illumination %, and Paksha
 */
export function getMoonPhase(localDate) {
  const noon = new Date(localDate.getFullYear(), localDate.getMonth(), localDate.getDate(), 12, 0, 0);
  const jd = toJulian(noon);
  const age = (((jd - KNOWN_NEW_MOON_JD) % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const fraction = age / SYNODIC_MONTH; // 0 = New Moon, 0.5 = Full Moon
  const illumination = Math.round(((1 - Math.cos(fraction * 2 * Math.PI)) / 2) * 100);

  let nameHi = 'शुक्ल पक्ष';
  let emoji = '🌔';

  if (fraction < 0.03 || fraction > 0.97) {
    nameHi = 'अमावस्या';
    emoji = '🌑';
  } else if (fraction < 0.22) {
    nameHi = 'शुक्ल बाल चंद्र';
    emoji = '🌒';
  } else if (fraction < 0.28) {
    nameHi = 'शुक्ल अष्टमी';
    emoji = '🌓';
  } else if (fraction < 0.47) {
    nameHi = 'शुक्ल पक्ष';
    emoji = '🌔';
  } else if (fraction < 0.53) {
    nameHi = 'पूर्णिमा';
    emoji = '🌕';
  } else if (fraction < 0.72) {
    nameHi = 'कृष्ण पक्ष';
    emoji = '🌖';
  } else if (fraction < 0.78) {
    nameHi = 'कृष्ण अष्टमी';
    emoji = '🌗';
  } else {
    nameHi = 'कृष्ण क्षीण चंद्र';
    emoji = '🌘';
  }

  return {
    ageDays: Math.round(age * 10) / 10,
    fraction,
    illumination,
    paksha: fraction < 0.5 ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष',
    nameHi,
    emoji
  };
}

export function formatTimeIST(date, useDev = false) {
  if (!(date instanceof Date) || Number.isNaN(date.valueOf())) return '—';
  const str = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return formatDigits(str.toUpperCase(), useDev);
}

export function formatRange(start, end, useDev = false) {
  return `${formatTimeIST(start, useDev)} – ${formatTimeIST(end, useDev)}`;
}

/**
 * Full Vedic Muhurat & Choghadiya report for any ISO date + location
 */
export function getDayAstronomy(isoDate, lat, lng) {
  const baseDate = parseLocalISO(isoDate) || new Date();
  const nextDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + 1);
  const weekdayIdx = baseDate.getDay(); // 0=Sun .. 6=Sat

  const todaySun = getSunTimes(baseDate, lat, lng);
  const tomorrowSun = getSunTimes(nextDate, lat, lng);

  const dayMs = todaySun.sunset - todaySun.sunrise;
  const nightMs = tomorrowSun.sunrise - todaySun.sunset;
  const daySlotMs = dayMs / 8;
  const nightSlotMs = nightMs / 8;

  // Build 8 Day Choghadiya slots
  const dayChoghadiya = [];
  const dStart = DAY_START_IDX[weekdayIdx];
  for (let i = 0; i < 8; i++) {
    const typeKey = DAY_CYCLE[(dStart + i) % 7];
    dayChoghadiya.push({
      ...CHOGHADIYA_META[typeKey],
      period: 'day',
      start: new Date(todaySun.sunrise.getTime() + i * daySlotMs),
      end: new Date(todaySun.sunrise.getTime() + (i + 1) * daySlotMs)
    });
  }

  // Build 8 Night Choghadiya slots
  const nightChoghadiya = [];
  const nStart = NIGHT_START_IDX[weekdayIdx];
  for (let i = 0; i < 8; i++) {
    const typeKey = NIGHT_CYCLE[(nStart + i) % 7];
    nightChoghadiya.push({
      ...CHOGHADIYA_META[typeKey],
      period: 'night',
      start: new Date(todaySun.sunset.getTime() + i * nightSlotMs),
      end: new Date(todaySun.sunset.getTime() + (i + 1) * nightSlotMs)
    });
  }

  const slotRange = (idx) => ({
    start: new Date(todaySun.sunrise.getTime() + idx * daySlotMs),
    end: new Date(todaySun.sunrise.getTime() + (idx + 1) * daySlotMs)
  });

  // Abhijit Muhurat: 1/15th of daytime centered at Solar Noon
  const muhuratHalfMs = (dayMs / 15) / 2;
  const abhijit = {
    start: new Date(todaySun.solarNoon.getTime() - muhuratHalfMs),
    end: new Date(todaySun.solarNoon.getTime() + muhuratHalfMs),
    isWednesday: weekdayIdx === 3
  };

  // Find active Choghadiya if current time falls within this day's Sunrise -> Next Sunrise
  const now = new Date();
  const allSlots = [...dayChoghadiya, ...nightChoghadiya];
  const activeChoghadiya =
    allSlots.find((s) => now >= s.start && now < s.end) || null;
  const remainingMinutes = activeChoghadiya
    ? Math.max(1, Math.round((activeChoghadiya.end - now) / 60000))
    : null;

  const dayHours = Math.floor(dayMs / 3600000);
  const dayMins = Math.round((dayMs % 3600000) / 60000);

  return {
    sunrise: todaySun.sunrise,
    sunset: todaySun.sunset,
    solarNoon: todaySun.solarNoon,
    dayLengthText: `${dayHours} घं ${dayMins} मि`,
    rahuKaal: slotRange(RAHU_SLOT[weekdayIdx]),
    yamaganda: slotRange(YAMA_SLOT[weekdayIdx]),
    gulikaKaal: slotRange(GULIKA_SLOT[weekdayIdx]),
    abhijit,
    dayChoghadiya,
    nightChoghadiya,
    activeChoghadiya,
    remainingMinutes,
    moon: getMoonPhase(baseDate)
  };
}