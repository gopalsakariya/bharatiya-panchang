import { parseLocalISO, formatDigits } from './utils.js';
import { getDishaShool } from './jyotish.js';

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

function normalizeDeg(deg) {
  return ((deg % 360) + 360) % 360;
}

/**
 * 60-Year Prabhava–Akshaya Samvatsara Lookup
 */
const SAMVATSARA_NAMES = [
  'प्रभव', 'विभव', 'शुक्ल', 'प्रमोद', 'प्रजापति', 'अंगिरा', 'श्रीमुख', 'भाव', 'युवा', 'धाता',
  'ईश्वर', 'बहुधान्य', 'प्रमाथी', 'विक्रम', 'वृष', 'चित्रभानु', 'सुभानु', 'तारण', 'पार्थिव', 'व्यय',
  'सर्वजित्', 'सर्वधारी', 'विरोधी', 'विकृति', 'खर', 'नन्दन', 'विजय', 'जय', 'मन्मथ', 'दुर्मुख',
  'हेमलम्ब', 'विलम्ब', 'विकारी', 'शार्वरी', 'प्लव', 'शुभकृत्', 'शोभकृत्', 'क्रोधी', 'विश्वावसु', 'पिंगल',
  'कालयुक्त', 'सिद्धार्थी', 'रौद्र', 'दुर्मति', 'दुन्दुभि', 'रुधिरोद्गारी', 'रक्ताक्ष', 'क्रोधन', 'क्षय', 'नल',
  'पिंगलाक्ष', 'सिद्ध', 'रौद्रि', 'दुर्मद', 'दुन्दुभ', 'अंगिरस', 'प्रमादी', 'आनन्द', 'राक्षस', 'अक्षय'
];

export function getSamvatsaraInfo(vikramYear) {
  const yr = Number(vikramYear);
  if (Number.isNaN(yr) || yr <= 0) return { num: 0, nameHi: '' };
  // Vikram Samvat 2080 = index 39 (पिंगल)
  const idx = (((yr - 2080 + 39) % 60) + 60) % 60;
  return {
    num: idx + 1,
    nameHi: SAMVATSARA_NAMES[idx] || ''
  };
}

/**
 * NOAA Solar Calculator for exact local Sunrise, Sunset & Solar Noon
 */
export function getSunTimes(isoDate, lat = 23.0225, lng = 72.5714) {
  const dt = parseLocalISO(isoDate) || new Date();
  const year = dt.getFullYear();
  const month = dt.getMonth() + 1;
  const day = dt.getDate();

  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn =
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  const n = jdn - 2451545.0 + 0.0008;
  const jStar = n - lng / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C =
    1.9148 * Math.sin(M * RAD) +
    0.02 * Math.sin(2 * M * RAD) +
    0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const jTransit =
    2451545.0 +
    jStar +
    0.0053 * Math.sin(M * RAD) -
    0.0069 * Math.sin(2 * lambda * RAD);

  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosOmega =
    (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) /
    (Math.cos(lat * RAD) * cosDec);

  if (cosOmega < -1 || cosOmega > 1) {
    const base = new Date(year, month - 1, day, 6, 30);
    const set = new Date(year, month - 1, day, 18, 30);
    return { sunrise: base, sunset: set, solarNoon: new Date(year, month - 1, day, 12, 30) };
  }

  const omega = Math.acos(cosOmega) * DEG;
  const jRise = jTransit - omega / 360;
  const jSet = jTransit + omega / 360;

  const jdToDate = (jd) => new Date((jd - 2440587.5) * 86400000);

  return {
    sunrise: jdToDate(jRise),
    sunset: jdToDate(jSet),
    solarNoon: jdToDate(jTransit)
  };
}

/**
 * Sidereal Solar & Lunar Longitudes (Lahiri / Chitrapaksha Ayanamsa)
 */
const NAKSHATRAS = [
  { nameHi: 'अश्विनी', deity: 'अश्विनी कुमार', lord: 'केतु', auspicious: true },
  { nameHi: 'भरणी', deity: 'यमराज', lord: 'शुक्र', auspicious: false },
  { nameHi: 'कृत्तिका', deity: 'अग्नि देव', lord: 'सूर्य', auspicious: false },
  { nameHi: 'रोहिणी', deity: 'प्रजापति ब्रह्मा', lord: 'चंद्र', auspicious: true },
  { nameHi: 'मृगशिरा', deity: 'सोम (चंद्र)', lord: 'मंगल', auspicious: true },
  { nameHi: 'आर्द्रा', deity: 'भगवान रुद्र', lord: 'राहु', auspicious: false },
  { nameHi: 'पुनर्वसु', deity: 'माता अदिति', lord: 'गुरु', auspicious: true },
  { nameHi: 'पुष्य', deity: 'बृहस्पति', lord: 'शनि', auspicious: true },
  { nameHi: 'आश्लेषा', deity: 'नाग देवता', lord: 'बुध', auspicious: false },
  { nameHi: 'मघा', deity: 'पितृ गण', lord: 'केतु', auspicious: false },
  { nameHi: 'पूर्वाफाल्गुनी', deity: 'भग (आदित्य)', lord: 'शुक्र', auspicious: false },
  { nameHi: 'उत्तराफाल्गुनी', deity: 'अर्यमा', lord: 'सूर्य', auspicious: true },
  { nameHi: 'हस्त', deity: 'सविता (सूर्य)', lord: 'चंद्र', auspicious: true },
  { nameHi: 'चित्रा', deity: 'त्वष्टा (विश्वकर्मा)', lord: 'मंगल', auspicious: true },
  { nameHi: 'स्वाति', deity: 'वायु देव', lord: 'राहु', auspicious: true },
  { nameHi: 'विशाखा', deity: 'इंद्राग्नि', lord: 'गुरु', auspicious: false },
  { nameHi: 'अनुराधा', deity: 'मित्र देव', lord: 'शनि', auspicious: true },
  { nameHi: 'ज्येष्ठा', deity: 'देवराज इंद्र', lord: 'बुध', auspicious: false },
  { nameHi: 'मूल', deity: 'निरृति', lord: 'केतु', auspicious: false },
  { nameHi: 'पूर्वाषाढ़ा', deity: 'जल देवता', lord: 'शुक्र', auspicious: false },
  { nameHi: 'उत्तराषाढ़ा', deity: 'विश्वेदेवा', lord: 'सूर्य', auspicious: true },
  { nameHi: 'श्रवण', deity: 'भगवान विष्णु', lord: 'चंद्र', auspicious: true },
  { nameHi: 'धनिष्ठा', deity: 'अष्ट वसु', lord: 'मंगल', auspicious: true },
  { nameHi: 'शतभिषा', deity: 'वरुण देव', lord: 'राहु', auspicious: true },
  { nameHi: 'पूर्वाभाद्रपद', deity: 'अजैकपाद', lord: 'गुरु', auspicious: false },
  { nameHi: 'उत्तराभाद्रपद', deity: 'अहिर्बुध्न्य', lord: 'शनि', auspicious: true },
  { nameHi: 'रेवती', deity: 'पूषा देव', lord: 'बुध', auspicious: true }
];

const NITYA_YOGAS = [
  { nameHi: 'विष्कुम्भ', auspicious: false },
  { nameHi: 'प्रीति', auspicious: true },
  { nameHi: 'आयुष्मान्', auspicious: true },
  { nameHi: 'सौभाग्य', auspicious: true },
  { nameHi: 'शोभन', auspicious: true },
  { nameHi: 'अतिगण्ड', auspicious: false },
  { nameHi: 'सुकर्मा', auspicious: true },
  { nameHi: 'धृति', auspicious: true },
  { nameHi: 'शूल', auspicious: false },
  { nameHi: 'गण्ड', auspicious: false },
  { nameHi: 'वृद्धि', auspicious: true },
  { nameHi: 'ध्रुव', auspicious: true },
  { nameHi: 'व्याघात', auspicious: false },
  { nameHi: 'हर्षण', auspicious: true },
  { nameHi: 'वज्र', auspicious: false },
  { nameHi: 'सिद्धि', auspicious: true },
  { nameHi: 'व्यतीपात', auspicious: false },
  { nameHi: 'वरीयान्', auspicious: true },
  { nameHi: 'परिघ', auspicious: false },
  { nameHi: 'शिव', auspicious: true },
  { nameHi: 'सिद्ध', auspicious: true },
  { nameHi: 'साध्य', auspicious: true },
  { nameHi: 'शुभ', auspicious: true },
  { nameHi: 'शुक्ल', auspicious: true },
  { nameHi: 'ब्रह्म', auspicious: true },
  { nameHi: 'इन्द्र', auspicious: true },
  { nameHi: 'वैधृति', auspicious: false }
];

const MOVABLE_KARANAS = ['बव', 'बालव', 'कौलव', 'तैतिल', 'गर', 'वणिज', 'विष्टि (भद्रा)'];

const RASHIS = [
  { nameHi: 'मेष', emoji: '♈' },
  { nameHi: 'वृषभ', emoji: '♉' },
  { nameHi: 'मिथुन', emoji: '♊' },
  { nameHi: 'कर्क', emoji: '♋' },
  { nameHi: 'सिंह', emoji: '♌' },
  { nameHi: 'कन्या', emoji: '♍' },
  { nameHi: 'तुला', emoji: '♎' },
  { nameHi: 'वृश्चिक', emoji: '♏' },
  { nameHi: 'धनु', emoji: '♐' },
  { nameHi: 'मकर', emoji: '♑' },
  { nameHi: 'कुम्भ', emoji: '♒' },
  { nameHi: 'मीन', emoji: '♓' }
];

const SANKRANTI_NAMES = [
  'मेष संक्रांति (सौर नववर्ष)',
  'वृषभ संक्रांति',
  'मिथुन संक्रांति',
  'कर्क संक्रांति (दक्षिणायन)',
  'सिंह संक्रांति',
  'कन्या संक्रांति',
  'तुला संक्रांति',
  'वृश्चिक संक्रांति',
  'धनु संक्रांति',
  'मकर संक्रांति (उत्तरायण)',
  'कुम्भ संक्रांति',
  'मीन संक्रांति'
];

const PANCHAK_BY_WEEKDAY = [
  'रोग पंचक',
  'राज पंचक',
  'अग्नि पंचक',
  'दोषरहित पंचक',
  'नृप पंचक',
  'चोर पंचक',
  'मृत्यु पंचक'
];

export function getSiderealPositions(dateObj) {
  const jd = dateObj.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const T = d / 36525.0;

  // Lahiri (Chitrapaksha) Ayanamsa
  const ayanamsa = 23.856808 + 1.3969713 * T;

  const M = normalizeDeg(357.529109 + 0.98560028 * d);
  const L0 = normalizeDeg(280.46646 + 0.98564736 * d);
  const C =
    1.914602 * Math.sin(M * RAD) +
    0.019993 * Math.sin(2 * M * RAD) +
    0.000289 * Math.sin(3 * M * RAD);
  const sunTrop = normalizeDeg(L0 + C);
  const sunSid = normalizeDeg(sunTrop - ayanamsa);

  const Lm = normalizeDeg(218.3164477 + 13.17639648 * d);
  const Mm = normalizeDeg(134.9633964 + 13.06499295 * d);
  const D = normalizeDeg(297.8501921 + 12.19074912 * d);
  const F = normalizeDeg(93.272095 + 13.22935024 * d);

  const moonTrop = normalizeDeg(
    Lm +
      6.288774 * Math.sin(Mm * RAD) +
      1.274027 * Math.sin((2 * D - Mm) * RAD) +
      0.658314 * Math.sin(2 * D * RAD) +
      0.213618 * Math.sin(2 * Mm * RAD) -
      0.185116 * Math.sin(M * RAD) -
      0.114332 * Math.sin(2 * F * RAD) +
      0.058793 * Math.sin((2 * D - 2 * Mm) * RAD) +
      0.057066 * Math.sin((2 * D - M - Mm) * RAD) +
      0.053322 * Math.sin((2 * D + Mm) * RAD)
  );
  const moonSid = normalizeDeg(moonTrop - ayanamsa);

  const nakSpan = 360 / 27;
  const nakIdx = Math.floor(moonSid / nakSpan) % 27;
  const nakOffset = moonSid - nakIdx * nakSpan;
  const pada = Math.floor(nakOffset / (nakSpan / 4)) + 1;
  const nakMeta = NAKSHATRAS[nakIdx];

  const yogaSum = normalizeDeg(sunSid + moonSid);
  const yogaIdx = Math.floor(yogaSum / nakSpan) % 27;
  const yogaMeta = NITYA_YOGAS[yogaIdx];

  const elongation = normalizeDeg(moonSid - sunSid);
  const karanaHalfIdx = Math.floor(elongation / 6);
  let karanaName = '';
  if (karanaHalfIdx === 0) karanaName = 'किंस्तुघ्न';
  else if (karanaHalfIdx === 57) karanaName = 'शकुनि';
  else if (karanaHalfIdx === 58) karanaName = 'चतुष्पद';
  else if (karanaHalfIdx === 59) karanaName = 'नाग';
  else karanaName = MOVABLE_KARANAS[(karanaHalfIdx - 1) % 7];

  const isBhadra = karanaName.includes('भद्रा');

  const chandraRashiIdx = Math.floor(moonSid / 30) % 12;
  const suryaRashiIdx = Math.floor(sunSid / 30) % 12;

  const isPanchak = moonSid >= 293.333333;
  const panchakName = isPanchak ? PANCHAK_BY_WEEKDAY[dateObj.getDay()] : '';

  return {
    sunSid,
    moonSid,
    nakshatra: {
      index: nakIdx + 1,
      nameHi: nakMeta.nameHi,
      pada,
      deity: nakMeta.deity,
      lord: nakMeta.lord,
      isAuspicious: nakMeta.auspicious
    },
    yoga: {
      index: yogaIdx + 1,
      nameHi: yogaMeta.nameHi,
      isAuspicious: yogaMeta.auspicious
    },
    karana: {
      index: karanaHalfIdx + 1,
      nameHi: karanaName,
      isBhadra
    },
    chandraRashi: { index: chandraRashiIdx + 1, ...RASHIS[chandraRashiIdx] },
    suryaRashi: { index: suryaRashiIdx + 1, ...RASHIS[suryaRashiIdx] },
    isPanchak,
    panchakName,
    isBhadra
  };
}

/**
 * Moon Phase, Age & Illumination %
 */
export function getMoonPhaseInfo(isoDate) {
  const dt = parseLocalISO(isoDate) || new Date();
  const noon = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 12, 0, 0);
  const synodicMonth = 29.53058867;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
  const daysSince = (noon.getTime() - knownNewMoon) / 86400000;
  const age = ((daysSince % synodicMonth) + synodicMonth) % synodicMonth;
  const phase = age / synodicMonth;
  const illumination = Math.round(((1 - Math.cos(2 * Math.PI * phase)) / 2) * 100);

  let nameHi = 'शुक्ल पक्ष';
  let emoji = '🌒';

  if (phase < 0.03 || phase >= 0.97) {
    nameHi = 'अमावस्या';
    emoji = '🌑';
  } else if (phase < 0.22) {
    nameHi = 'शुक्ल बाल चंद्र';
    emoji = '🌒';
  } else if (phase < 0.28) {
    nameHi = 'शुक्ल अष्टमी';
    emoji = '🌓';
  } else if (phase < 0.47) {
    nameHi = 'शुक्ल वृद्धि चंद्र';
    emoji = '🌔';
  } else if (phase < 0.53) {
    nameHi = 'पूर्णिमा';
    emoji = '🌕';
  } else if (phase < 0.72) {
    nameHi = 'कृष्ण क्षीण चंद्र';
    emoji = '🌖';
  } else if (phase < 0.78) {
    nameHi = 'कृष्ण अष्टमी';
    emoji = '🌗';
  } else {
    nameHi = 'कृष्ण अमावस्या समीप';
    emoji = '🌘';
  }

  return { age: Math.round(age * 10) / 10, phase, illumination, nameHi, emoji };
}

/**
 * Choghadiya Engine (8 Day + 8 Night dynamic slots)
 */
const CHOGHADIYA_META = {
  Amrit: { hi: 'अमृत', quality: 'best', desc: 'सभी शुभ कार्यों के लिए सर्वोत्तम' },
  Shubh: { hi: 'शुभ', quality: 'good', desc: 'विवाह, पूजा व मंगल कार्य हेतु शुभ' },
  Labh: { hi: 'लाभ', quality: 'good', desc: 'नया व्यापार, शिक्षा व निवेश हेतु शुभ' },
  Char: { hi: 'चर', quality: 'neutral', desc: 'यात्रा एवं गतिशील कार्यों हेतु ठीक' },
  Udveg: { hi: 'उद्वेग', quality: 'bad', desc: 'मानसिक तनाव — शुभ कार्य टालें' },
  Rog: { hi: 'रोग', quality: 'bad', desc: 'स्वास्थ्य व विवाद भय — अशुभ' },
  Kaal: { hi: 'काल', quality: 'bad', desc: 'हानि व विलंब — नए कार्य वर्जित' }
};

const DAY_CHOGHADIYA_ORDER = [
  ['Udveg', 'Char', 'Labh', 'Amrit', 'Kaal', 'Shubh', 'Rog', 'Udveg'],
  ['Amrit', 'Kaal', 'Shubh', 'Rog', 'Udveg', 'Char', 'Labh', 'Amrit'],
  ['Rog', 'Udveg', 'Char', 'Labh', 'Amrit', 'Kaal', 'Shubh', 'Rog'],
  ['Labh', 'Amrit', 'Kaal', 'Shubh', 'Rog', 'Udveg', 'Char', 'Labh'],
  ['Shubh', 'Rog', 'Udveg', 'Char', 'Labh', 'Amrit', 'Kaal', 'Shubh'],
  ['Char', 'Labh', 'Amrit', 'Kaal', 'Shubh', 'Rog', 'Udveg', 'Char'],
  ['Kaal', 'Shubh', 'Rog', 'Udveg', 'Char', 'Labh', 'Amrit', 'Kaal']
];

const NIGHT_CHOGHADIYA_ORDER = [
  ['Shubh', 'Amrit', 'Char', 'Rog', 'Kaal', 'Labh', 'Udveg', 'Shubh'],
  ['Char', 'Rog', 'Kaal', 'Labh', 'Udveg', 'Shubh', 'Amrit', 'Char'],
  ['Kaal', 'Labh', 'Udveg', 'Shubh', 'Amrit', 'Char', 'Rog', 'Kaal'],
  ['Udveg', 'Shubh', 'Amrit', 'Char', 'Rog', 'Kaal', 'Labh', 'Udveg'],
  ['Amrit', 'Char', 'Rog', 'Kaal', 'Labh', 'Udveg', 'Shubh', 'Amrit'],
  ['Rog', 'Kaal', 'Labh', 'Udveg', 'Shubh', 'Amrit', 'Char', 'Rog'],
  ['Labh', 'Udveg', 'Shubh', 'Amrit', 'Char', 'Rog', 'Kaal', 'Labh']
];

/**
 * Gowri Panchangam Engine (8 Day + 8 Night segments)
 */
const GOWRI_META = {
  Amirdha: { hi: 'अमृत गौरी', quality: 'best', desc: 'सभी शुभ, मांगलिक एवं धार्मिक कार्यों हेतु सर्वोत्तम' },
  Dhanam: { hi: 'धन गौरी', quality: 'good', desc: 'धन-संपत्ति, निवेश, व्यवसाय व गृह कार्य हेतु शुभ' },
  Sugam: { hi: 'सुख गौरी', quality: 'good', desc: 'विवाह, उत्सव, वस्त्र-आभूषण एवं परिवार सुख हेतु' },
  Laabam: { hi: 'लाभ गौरी', quality: 'good', desc: 'लाभ, विद्यारंभ, व्यापार एवं शुभ यात्रा हेतु' },
  Uthi: { hi: 'उद्योग गौरी', quality: 'neutral', desc: 'सामान्य परिश्रम एवं दैनिक कार्यों हेतु मध्यम' },
  Soram: { hi: 'चोर गौरी', quality: 'bad', desc: 'हानि व चोरी भय — मूल्यवान लेनदेन टालें' },
  Rogam: { hi: 'रोग गौरी', quality: 'bad', desc: 'स्वास्थ्य व थकान — नए शुभ कार्य वर्जित' },
  Visham: { hi: 'विष गौरी', quality: 'bad', desc: 'बाधा व विलंब — मांगलिक कार्य टालें' }
};

const DAY_GOWRI_ORDER = [
  ['Uthi', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam', 'Soram', 'Visham', 'Sugam'],
  ['Amirdha', 'Rogam', 'Laabam', 'Dhanam', 'Soram', 'Visham', 'Sugam', 'Uthi'],
  ['Rogam', 'Laabam', 'Dhanam', 'Soram', 'Visham', 'Sugam', 'Uthi', 'Amirdha'],
  ['Laabam', 'Dhanam', 'Soram', 'Visham', 'Sugam', 'Uthi', 'Amirdha', 'Rogam'],
  ['Dhanam', 'Soram', 'Visham', 'Sugam', 'Uthi', 'Amirdha', 'Rogam', 'Laabam'],
  ['Soram', 'Visham', 'Sugam', 'Uthi', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam'],
  ['Visham', 'Sugam', 'Uthi', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam', 'Soram']
];

const NIGHT_GOWRI_ORDER = [
  ['Sugam', 'Soram', 'Dhanam', 'Laabam', 'Rogam', 'Amirdha', 'Uthi', 'Visham'],
  ['Amirdha', 'Uthi', 'Visham', 'Sugam', 'Soram', 'Dhanam', 'Laabam', 'Rogam'],
  ['Uthi', 'Visham', 'Sugam', 'Soram', 'Dhanam', 'Laabam', 'Rogam', 'Amirdha'],
  ['Visham', 'Sugam', 'Soram', 'Dhanam', 'Laabam', 'Rogam', 'Amirdha', 'Uthi'],
  ['Sugam', 'Soram', 'Dhanam', 'Laabam', 'Rogam', 'Amirdha', 'Uthi', 'Visham'],
  ['Rogam', 'Amirdha', 'Uthi', 'Visham', 'Sugam', 'Soram', 'Dhanam', 'Laabam'],
  ['Laabam', 'Rogam', 'Amirdha', 'Uthi', 'Visham', 'Sugam', 'Soram', 'Dhanam']
];

/**
 * 24-Hour Planetary Hora Engine
 */
const HORA_PLANETS = [
  { key: 'Sun', hi: 'सूर्य होरा', lordHi: 'सूर्य देव', quality: 'neutral', desc: 'राजकीय कार्य, उच्च अधिकारियों से भेंट व आत्मबल हेतु' },
  { key: 'Venus', hi: 'शुक्र होरा', lordHi: 'शुक्र देव', quality: 'best', desc: 'विवाह, कला, वस्त्र-आभूषण क्रय व आनंद हेतु सर्वोत्तम' },
  { key: 'Mercury', hi: 'बुध होरा', lordHi: 'बुध देव', quality: 'good', desc: 'विद्या, व्यापार, लेखन, हिसाब व यात्रा हेतु शुभ' },
  { key: 'Moon', hi: 'चंद्र होरा', lordHi: 'चंद्र देव', quality: 'good', desc: 'मन की शांति, जल कार्य, गृह कार्य व सौम्य कार्यों हेतु' },
  { key: 'Saturn', hi: 'शनि होरा', lordHi: 'शनि देव', quality: 'bad', desc: 'कठिन श्रम व लोहा-मशीनरी हेतु — नए मांगलिक कार्य टालें' },
  { key: 'Jupiter', hi: 'गुरु होरा', lordHi: 'बृहस्पति देव', quality: 'best', desc: 'धर्म, विवाह, शिक्षा, मंत्र दीक्षा व निवेश हेतु सर्वोत्तम' },
  { key: 'Mars', hi: 'मंगल होरा', lordHi: 'मंगल देव', quality: 'bad', desc: 'साहस व भूमि कार्य हेतु — वाद-विवाद एवं यात्रा से बचें' }
];

const WEEKDAY_START_HORA = [0, 3, 6, 2, 5, 1, 4];

const RAHU_SEGMENT = [8, 2, 7, 5, 6, 4, 3];
const YAMAGANDA_SEGMENT = [5, 4, 3, 2, 1, 7, 6];
const GULIKA_SEGMENT = [7, 6, 5, 4, 3, 2, 1];

export function getDayAstronomy(isoDate, lat = 23.0225, lng = 72.5714, now = new Date()) {
  const dt = parseLocalISO(isoDate) || new Date();
  const dow = dt.getDay();

  const todaySun = getSunTimes(isoDate, lat, lng);
  const nextDate = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1);
  const nextISO = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;
  const tomorrowSun = getSunTimes(nextISO, lat, lng);

  const sunriseMs = todaySun.sunrise.getTime();
  const sunsetMs = todaySun.sunset.getTime();
  const nextSunriseMs = tomorrowSun.sunrise.getTime();

  const dayDuration = sunsetMs - sunriseMs;
  const nightDuration = nextSunriseMs - sunsetMs;
  const daySlotMs = dayDuration / 8;
  const nightSlotMs = nightDuration / 8;

  const dayChoghadiya = DAY_CHOGHADIYA_ORDER[dow].map((key, idx) => ({
    key,
    ...CHOGHADIYA_META[key],
    start: new Date(sunriseMs + idx * daySlotMs),
    end: new Date(sunriseMs + (idx + 1) * daySlotMs),
    period: 'day'
  }));

  const nightChoghadiya = NIGHT_CHOGHADIYA_ORDER[dow].map((key, idx) => ({
    key,
    ...CHOGHADIYA_META[key],
    start: new Date(sunsetMs + idx * nightSlotMs),
    end: new Date(sunsetMs + (idx + 1) * nightSlotMs),
    period: 'night'
  }));

  const dayGowri = DAY_GOWRI_ORDER[dow].map((key, idx) => ({
    key,
    ...GOWRI_META[key],
    start: new Date(sunriseMs + idx * daySlotMs),
    end: new Date(sunriseMs + (idx + 1) * daySlotMs),
    period: 'day'
  }));

  const nightGowri = NIGHT_GOWRI_ORDER[dow].map((key, idx) => ({
    key,
    ...GOWRI_META[key],
    start: new Date(sunsetMs + idx * nightSlotMs),
    end: new Date(sunsetMs + (idx + 1) * nightSlotMs),
    period: 'night'
  }));

  const startHoraIdx = WEEKDAY_START_HORA[dow];
  const dayHoraMs = dayDuration / 12;
  const nightHoraMs = nightDuration / 12;

  const dayHora = Array.from({ length: 12 }, (_, idx) => {
    const planet = HORA_PLANETS[(startHoraIdx + idx) % 7];
    return {
      ...planet,
      hourNum: idx + 1,
      start: new Date(sunriseMs + idx * dayHoraMs),
      end: new Date(sunriseMs + (idx + 1) * dayHoraMs),
      period: 'day'
    };
  });

  const nightHora = Array.from({ length: 12 }, (_, idx) => {
    const planet = HORA_PLANETS[(startHoraIdx + 12 + idx) % 7];
    return {
      ...planet,
      hourNum: idx + 13,
      start: new Date(sunsetMs + idx * nightHoraMs),
      end: new Date(sunsetMs + (idx + 1) * nightHoraMs),
      period: 'night'
    };
  });

  const makeOctant = (segNum) => ({
    start: new Date(sunriseMs + (segNum - 1) * daySlotMs),
    end: new Date(sunriseMs + segNum * daySlotMs)
  });

  const rahuKaal = makeOctant(RAHU_SEGMENT[dow]);
  const yamaganda = makeOctant(YAMAGANDA_SEGMENT[dow]);
  const gulikaKaal = makeOctant(GULIKA_SEGMENT[dow]);

  const noonMs = todaySun.solarNoon.getTime();
  const abhijitHalf = dayDuration / 30;
  const abhijit = {
    start: new Date(noonMs - abhijitHalf),
    end: new Date(noonMs + abhijitHalf),
    isWednesday: dow === 3
  };

  // Brahma Muhurta (96 minutes to 48 minutes before local Sunrise) & Sandhya Vandan windows
  const brahmaMuhurta = {
    start: new Date(sunriseMs - 96 * 60000),
    end: new Date(sunriseMs - 48 * 60000)
  };
  const pratahSandhya = {
    start: new Date(sunriseMs - 48 * 60000),
    end: new Date(sunriseMs + 24 * 60000)
  };
  const sayamSandhya = {
    start: new Date(sunsetMs - 24 * 60000),
    end: new Date(sunsetMs + 48 * 60000)
  };

  const sidToday = getSiderealPositions(todaySun.sunrise);
  const sidTomorrow = getSiderealPositions(tomorrowSun.sunrise);
  const sankrantiName =
    sidToday.suryaRashi.index !== sidTomorrow.suryaRashi.index
      ? SANKRANTI_NAMES[sidTomorrow.suryaRashi.index - 1]
      : '';

  const nowMs = now.getTime();
  const allChog = [...dayChoghadiya, ...nightChoghadiya];
  const activeChoghadiya =
    allChog.find((s) => nowMs >= s.start.getTime() && nowMs < s.end.getTime()) || null;
  const remainingMinutes = activeChoghadiya
    ? Math.max(1, Math.round((activeChoghadiya.end.getTime() - nowMs) / 60000))
    : 0;

  const allHoras = [...dayHora, ...nightHora];
  const activeHora =
    allHoras.find((h) => nowMs >= h.start.getTime() && nowMs < h.end.getTime()) || null;

  const allGowri = [...dayGowri, ...nightGowri];
  const activeGowri =
    allGowri.find((g) => nowMs >= g.start.getTime() && nowMs < g.end.getTime()) || null;

  const totalMins = Math.round(dayDuration / 60000);
  const dayLengthText = `${Math.floor(totalMins / 60)} घं ${totalMins % 60} मि`;

  return {
    sunrise: todaySun.sunrise,
    sunset: todaySun.sunset,
    solarNoon: todaySun.solarNoon,
    tomorrowSunrise: tomorrowSun.sunrise,
    dayLengthMs: dayDuration,
    dayLengthText,
    moon: getMoonPhaseInfo(isoDate),
    ...sidToday,
    sankrantiName,
    dishaShool: getDishaShool(dow),
    brahmaMuhurta,
    pratahSandhya,
    sayamSandhya,
    abhijit,
    rahuKaal,
    yamaganda,
    gulikaKaal,
    dayChoghadiya,
    nightChoghadiya,
    activeChoghadiya,
    remainingMinutes,
    dayHora,
    nightHora,
    activeHora,
    dayGowri,
    nightGowri,
    activeGowri
  };
}

export function formatTimeIST(dateObj, useDev = false) {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '--:--';
  const str = dateObj.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return useDev ? formatDigits(str.toUpperCase(), true) : str.toUpperCase();
}

export function formatRange(start, end, useDev = false) {
  return `${formatTimeIST(start, useDev)} – ${formatTimeIST(end, useDev)}`;
}