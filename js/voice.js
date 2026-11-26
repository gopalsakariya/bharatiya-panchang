import { formatTimeIST, formatRange } from './astronomy.js';
import { formatGregorianFullHi, showToast } from './utils.js';

// ==========================================================================
// 1. VOICE NARRATOR (Web Speech API)
// ==========================================================================

let activeUtterance = null;

export function isVoiceSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isSpeaking() {
  return isVoiceSupported() && window.speechSynthesis.speaking;
}

export function stopSpeaking() {
  if (!isVoiceSupported()) return;
  window.speechSynthesis.cancel();
  activeUtterance = null;
}

function pickBestVoice(langCode = 'hi') {
  const voices = window.speechSynthesis.getVoices() || [];
  const prefix = langCode === 'gu' ? 'gu' : langCode === 'en' ? 'en-IN' : 'hi';
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix.toLowerCase())) ||
    voices.find((v) => v.lang.toLowerCase().includes('in')) ||
    voices[0] ||
    null
  );
}

export function speakDayPanchang(
  row,
  { astro = null, location = null, lang = 'hi', familyEvents = [], onEnd = null } = {}
) {
  if (!isVoiceSupported()) {
    showToast('इस ब्राउज़र में वॉइस सुविधा उपलब्ध नहीं है');
    return false;
  }

  // Toggle off if already speaking
  if (window.speechSynthesis.speaking) {
    stopSpeaking();
    if (onEnd) onEnd();
    return false;
  }

  const dateText = formatGregorianFullHi(row.isoDate, row.weekday, false);
  const parts = [
    `नमस्कार। भारतीय पंचांग।`,
    `दिनांक ${dateText}।`,
    `हिन्दू माह ${row.monthHi}, तिथि ${row.tithi}।`,
    `विक्रम संवत ${row.vikramYear}।`,
    row.ritu ? `वर्तमान ऋतु ${row.ritu} है।` : ''
  ];

  if (astro) {
    parts.push(
      `${location?.name || 'आपके शहर'} में सूर्योदय ${formatTimeIST(astro.sunrise, false)} और सूर्यास्त ${formatTimeIST(astro.sunset, false)} है।`
    );
    parts.push(`राहुकाल ${formatRange(astro.rahuKaal.start, astro.rahuKaal.end, false)} रहेगा।`);
  }

  if (row.hasFestival) {
    parts.push(`आज के प्रमुख पर्व एवं विशेष: ${row.combinedNotes}।`);
  }

  if (familyEvents.length > 0) {
    parts.push(`पारिवारिक विशेष तिथि: ${familyEvents.map((e) => e.title).join(', ')}।`);
  }

  const script = parts.filter(Boolean).join(' ');
  const utterance = new SpeechSynthesisUtterance(script);
  const voice = pickBestVoice(lang);
  if (voice) utterance.voice = voice;
  utterance.lang = lang === 'gu' ? 'gu-IN' : lang === 'en' ? 'en-IN' : 'hi-IN';
  utterance.rate = 0.95;

  utterance.onend = () => {
    activeUtterance = null;
    if (onEnd) onEnd();
  };
  utterance.onerror = () => {
    activeUtterance = null;
    if (onEnd) onEnd();
  };

  activeUtterance = utterance;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}

// ==========================================================================
// 2. HINGLISH + TYPO-TOLERANT FUZZY SEARCH ENGINE (100% Offline)
// ==========================================================================

const HINGLISH_SYNONYMS = {
  diwali: ['दीपावली', 'दिवाली'],
  deepawali: ['दीपावली', 'दिवाली'],
  holi: ['होली', 'होलिका', 'धुलेंडी'],
  ekadashi: ['एकादशी', 'ग्यारस'],
  ekadasi: ['एकादशी', 'ग्यारस'],
  gyaras: ['एकादशी', 'ग्यारस'],
  purnima: ['पूर्णिमा', 'पूनम'],
  poornima: ['पूर्णिमा', 'पूनम'],
  poonam: ['पूर्णिमा', 'पूनम'],
  amavasya: ['अमावस्या', 'अमावस'],
  amavas: ['अमावस्या', 'अमावस'],
  navratri: ['नवरात्रि', 'नवरात्र'],
  shivratri: ['शिवरात्रि', 'महाशिवरात्रि'],
  janmashtami: ['जन्माष्टमी', 'अष्टमी'],
  ganesh: ['गणेश', 'चतुर्थी'],
  chaturthi: ['चतुर्थी', 'चौथ'],
  chauth: ['चतुर्थी', 'चौथ'],
  pradosh: ['प्रदोष'],
  raksha: ['रक्षाबंधन', 'राखी'],
  rakhi: ['रक्षाबंधन', 'राखी'],
  dussehra: ['दशहरा', 'विजयादशमी'],
  dashera: ['दशहरा', 'विजयादशमी'],
  sankranti: ['संक्रांति', 'उत्तरायण'],
  uttarayan: ['संक्रांति', 'उत्तरायण'],
  ram: ['राम', 'रामनवमी'],
  navami: ['नवमी'],
  hanuman: ['हनुमान'],
  teej: ['तीज', 'तृतीया'],
  panchami: ['पंचमी'],
  saptami: ['सप्तमी'],
  ashtami: ['अष्टमी'],
  dwadashi: ['द्वादशी'],
  trayodashi: ['त्रयोदशी'],
  chaitra: ['चैत्र'],
  vaisakh: ['वैशाख'],
  jyeshtha: ['ज्येष्ठ'],
  ashadh: ['आषाढ़'],
  shravan: ['श्रावण', 'सावन'],
  sawan: ['श्रावण', 'सावन'],
  bhadrapad: ['भाद्रपद', 'भादो'],
  ashvin: ['आश्विन', 'क्वार'],
  kartik: ['कार्तिक'],
  margashirsha: ['मार्गशीर्ष', 'अगहन'],
  paush: ['पौष', 'पूस'],
  magh: ['माघ'],
  phalgun: ['फाल्गुन', 'फागुन']
};

function expandQueryTokens(rawQuery) {
  const tokens = String(rawQuery || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return tokens.map((tok) => {
    const variants = [tok];
    for (const [key, mappedList] of Object.entries(HINGLISH_SYNONYMS)) {
      if (key.includes(tok) || tok.includes(key)) {
        variants.push(...mappedList);
      }
    }
    return [...new Set(variants)];
  });
}

function editDistanceAtMostOne(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      diffs++;
      if (diffs > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  return true;
}

/**
 * Matches Devanagari, English, Hinglish synonyms, or 1-char typo words
 */
export function matchesFuzzyQuery(row, rawQuery) {
  const clean = String(rawQuery || '').trim();
  if (!clean) return true;

  const haystack = `${row.combinedNotes} ${row.monthHi} ${row.monthName} ${row.tithi} ${row.isoDate} ${row.vikramYear} ${row.ritu}`.toLowerCase();
  const hayWords = haystack.split(/[\s,•\-()]+/).filter((w) => w.length >= 3);
  const tokenGroups = expandQueryTokens(clean);

  return tokenGroups.every((variants) =>
    variants.some((v) => {
      if (haystack.includes(v)) return true;
      if (v.length >= 4) {
        return hayWords.some((hw) => editDistanceAtMostOne(v, hw));
      }
      return false;
    })
  );
}