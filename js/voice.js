import { showToast } from './utils.js';

// Hinglish -> Devanagari phonetic aliases so typing English letters finds Hindi festivals
const HINGLISH_ALIASES = [
  ['ekadashi', 'एकादशी'],
  ['ekadasi', 'एकादशी'],
  ['gyaras', 'एकादशी'],
  ['purnima', 'पूर्णिमा'],
  ['poonam', 'पूर्णिमा'],
  ['amavasya', 'अमावस्या'],
  ['amavas', 'अमावस्या'],
  ['diwali', 'दिवाली दीपावली'],
  ['deepavali', 'दीपावली'],
  ['holi', 'होली'],
  ['shivratri', 'शिवरात्रि'],
  ['mahashivratri', 'महाशिवरात्रि'],
  ['navratri', 'नवरात्रि'],
  ['dussehra', 'दशहरा विजयादशमी'],
  ['vijayadashami', 'विजयादशमी'],
  ['janmashtami', 'जन्माष्टमी'],
  ['raksha', 'रक्षाबंधन'],
  ['rakhi', 'रक्षाबंधन'],
  ['ganesh', 'गणेश'],
  ['chaturthi', 'चतुर्थी'],
  ['sankashti', 'संकष्टी'],
  ['pradosh', 'प्रदोष'],
  ['sankranti', 'संक्रांति'],
  ['makar', 'मकर'],
  ['ram navami', 'राम नवमी'],
  ['hanuman', 'हनुमान'],
  ['jayanti', 'जयंती'],
  ['guru', 'गुरु'],
  ['chaitra', 'चैत्र'],
  ['vaishakh', 'वैशाख'],
  ['jyeshtha', 'ज्येष्ठ'],
  ['ashadha', 'आषाढ़'],
  ['shravan', 'श्रावण'],
  ['sawan', 'श्रावण'],
  ['bhadrapada', 'भाद्रपद'],
  ['bhado', 'भाद्रपद'],
  ['ashwin', 'आश्विन'],
  ['kartik', 'कार्तिक'],
  ['margashirsha', 'मार्गशीर्ष'],
  ['paush', 'पौष'],
  ['magha', 'माघ'],
  ['phalgun', 'फाल्गुन']
];

export function matchesFuzzyQuery(row, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return true;

  const haystack = `${row.combinedNotes} ${row.monthHi} ${row.monthName} ${row.tithi} ${row.vikramYear} ${row.isoDate}`.toLowerCase();
  if (haystack.includes(q)) return true;

  for (const [eng, devWords] of HINGLISH_ALIASES) {
    if (q.includes(eng) || eng.startsWith(q)) {
      const tokens = devWords.split(' ');
      if (tokens.some((tok) => haystack.includes(tok))) {
        return true;
      }
    }
  }
  return false;
}

let activeUtterance = null;

export function isSpeaking() {
  return Boolean('speechSynthesis' in window && window.speechSynthesis.speaking);
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  activeUtterance = null;
}

function pickBestVoice(langCode = 'hi') {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const targetPrefix = langCode === 'gu' ? 'gu' : langCode === 'en' ? 'en-IN' : 'hi';
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix.toLowerCase())) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
    voices.find((v) => v.lang.toLowerCase().includes('in')) ||
    null
  );
}

/**
 * Speak any custom Hindi/Sanskrit text (Vrat Kathas, Sankalpa, Aarti)
 */
export function speakCustomText(text, { lang = 'hi', onEnd } = {}) {
  if (!('speechSynthesis' in window)) {
    showToast('इस ब्राउज़र में वॉइस सुविधा उपलब्ध नहीं है');
    return false;
  }

  if (isSpeaking()) {
    stopSpeaking();
    if (onEnd) onEnd();
    return false;
  }

  const utter = new SpeechSynthesisUtterance(String(text || ''));
  const voice = pickBestVoice(lang);
  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang;
  } else {
    utter.lang = lang === 'gu' ? 'gu-IN' : lang === 'en' ? 'en-IN' : 'hi-IN';
  }
  utter.rate = 0.94;
  utter.pitch = 1.0;

  utter.onend = () => {
    activeUtterance = null;
    if (onEnd) onEnd();
  };
  utter.onerror = () => {
    activeUtterance = null;
    if (onEnd) onEnd();
  };

  activeUtterance = utter;
  window.speechSynthesis.speak(utter);
  return true;
}

export function speakDayPanchang(row, { astro, location, lang = 'hi', familyEvents = [], onEnd } = {}) {
  if (!('speechSynthesis' in window)) {
    showToast('इस ब्राउज़र में वॉइस सुविधा उपलब्ध नहीं है');
    return false;
  }

  if (isSpeaking()) {
    stopSpeaking();
    if (onEnd) onEnd();
    return false;
  }

  const parts = [
    `भारतीय पंचांग। स्थान ${location?.name || 'भारत'}।`,
    `आज ${row.monthHi} मास, तिथि ${row.tithi}, विक्रम संवत ${row.vikramYear} है।`,
    astro?.nakshatra ? `नक्षत्र ${astro.nakshatra.nameHi}, योग ${astro.yoga.nameHi}।` : '',
    row.ritu ? `ऋतु ${row.ritu}।` : '',
    row.hasFestival ? `आज के प्रमुख पर्व और विशेष: ${row.combinedNotes}।` : 'आज कोई विशेष पर्व दर्ज नहीं है।',
    familyEvents.length > 0 ? `परिवार तिथि स्मरण: ${familyEvents.map((e) => e.title).join(', ')}।` : ''
  ];

  if (astro?.activeChoghadiya) {
    parts.push(`अभी ${astro.activeChoghadiya.hi} चौघड़िया चल रहा है।`);
  }

  return speakCustomText(parts.filter(Boolean).join(' '), { lang, onEnd });
}