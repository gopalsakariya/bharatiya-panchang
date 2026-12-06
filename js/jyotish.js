import { getSiderealPositions } from './astronomy.js';
import { parseLocalISO } from './utils.js';

export const NAKSHATRA_LIST = [
  'अश्विनी', 'भरणी', 'कृत्तिका', 'रोहिणी', 'मृगशिरा', 'आर्द्रा', 'पुनर्वसु', 'पुष्य', 'आश्लेषा',
  'मघा', 'पूर्वाफाल्गुनी', 'उत्तराफाल्गुनी', 'हस्त', 'चित्रा', 'स्वाति', 'विशाखा', 'अनुराधा', 'ज्येष्ठा',
  'मूल', 'पूर्वाषाढ़ा', 'उत्तराषाढ़ा', 'श्रवण', 'धनिष्ठा', 'शतभिषा', 'पूर्वाभाद्रपद', 'उत्तराभाद्रपद', 'रेवती'
];

export const RASHI_LIST = [
  { nameHi: 'मेष', lordHi: 'मंगल', lordIdx: 2, vashya: 'चतुष्पद', varna: 2 },
  { nameHi: 'वृषभ', lordHi: 'शुक्र', lordIdx: 5, vashya: 'चतुष्पद', varna: 3 },
  { nameHi: 'मिथुन', lordHi: 'बुध', lordIdx: 3, vashya: 'द्विपद', varna: 4 },
  { nameHi: 'कर्क', lordHi: 'चंद्र', lordIdx: 1, vashya: 'जलचर', varna: 1 },
  { nameHi: 'सिंह', lordHi: 'सूर्य', lordIdx: 0, vashya: 'वनचर', varna: 2 },
  { nameHi: 'कन्या', lordHi: 'बुध', lordIdx: 3, vashya: 'द्विपद', varna: 3 },
  { nameHi: 'तुला', lordHi: 'शुक्र', lordIdx: 5, vashya: 'द्विपद', varna: 4 },
  { nameHi: 'वृश्चिक', lordHi: 'मंगल', lordIdx: 2, vashya: 'कीट', varna: 1 },
  { nameHi: 'धनु', lordHi: 'गुरु', lordIdx: 4, vashya: 'द्विपद', varna: 2 },
  { nameHi: 'मकर', lordHi: 'शनि', lordIdx: 6, vashya: 'जलचर', varna: 3 },
  { nameHi: 'कुम्भ', lordHi: 'शनि', lordIdx: 6, vashya: 'द्विपद', varna: 4 },
  { nameHi: 'मीन', lordHi: 'गुरु', lordIdx: 4, vashya: 'जलचर', varna: 1 }
];

// Per-Nakshatra (0..26) Ashtakoota attributes
// Gana: 0=देव, 1=मनुष्य, 2=राक्षस
const NAK_GANA = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];
const GANA_LABELS = ['देव गण', 'मनुष्य गण', 'राक्षस गण'];

// Nadi: 0=आदि, 1=मध्य, 2=अन्त्य
const NAK_NADI = [0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2];
const NADI_LABELS = ['आदि नाड़ी', 'मध्य नाड़ी', 'अन्त्य नाड़ी'];

// Yoni animal index (0..13)
const NAK_YONI = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
const YONI_LABELS = [
  'अश्व (घोड़ा)', 'गज (हाथी)', 'मेष (भेड़)', 'सर्प', 'श्वान', 'मार्जार (बिल्ली)',
  'मूषक', 'गौ', 'महिष (भैंस)', 'व्याघ्र (बाघ)', 'मृग (हिरण)', 'वानर', 'नकुल (नेवला)', 'सिंह'
];

// Planetary friendship matrix (0=Sun, 1=Moon, 2=Mars, 3=Mercury, 4=Jupiter, 5=Venus, 6=Saturn)
// 1=Friend, 0=Neutral, -1=Enemy
const PLANET_REL = [
  [1, 1, 1, 0, 1, -1, -1],
  [1, 1, 0, 1, 0, 0, 0],
  [1, 1, 1, -1, 1, 0, 0],
  [1, -1, 0, 1, 0, 1, 0],
  [1, 1, 1, -1, 1, -1, 0],
  [-1, -1, 0, 1, 0, 1, 1],
  [-1, -1, -1, 1, 0, 1, 1]
];

/**
 * 1. Janma Rashi & Nakshatra Calculator from Birth Date, Local Time & Coordinates
 */
export function calculateJanmaKundli(birthDateISO, birthTimeStr = '12:00', lng = 72.5714) {
  const dt = parseLocalISO(birthDateISO) || new Date();
  const [hh, mm] = String(birthTimeStr || '12:00').split(':').map((n) => Number(n) || 0);

  // Convert local IST (UTC+5:30) wall time into exact UTC Date
  const utcMs = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate(), hh, mm, 0) - 5.5 * 3600000;
  const exactDate = new Date(utcMs);
  const sid = getSiderealPositions(exactDate);

  const nakIdx = sid.nakshatra.index - 1;
  const rashiIdx = sid.chandraRashi.index - 1;
  const rashiMeta = RASHI_LIST[rashiIdx];

  return {
    nakshatraIndex: nakIdx,
    nakshatraName: sid.nakshatra.nameHi,
    pada: sid.nakshatra.pada,
    deity: sid.nakshatra.deity,
    nakLord: sid.nakshatra.lord,
    rashiIndex: rashiIdx,
    rashiName: sid.chandraRashi.nameHi,
    rashiEmoji: sid.chandraRashi.emoji,
    rashiLord: rashiMeta.lordHi,
    suryaRashiName: sid.suryaRashi.nameHi,
    gana: GANA_LABELS[NAK_GANA[nakIdx]],
    nadi: NADI_LABELS[NAK_NADI[nakIdx]],
    yoni: YONI_LABELS[NAK_YONI[nakIdx]],
    vashya: rashiMeta.vashya,
    lng
  };
}

/**
 * 2. Ashtakoota 36-Guna Kundli Milan
 */
export function calculateAshtakootaMilan(brideNakIdx, bridePada, groomNakIdx, groomPada) {
  const bNak = Number(brideNakIdx) % 27;
  const gNak = Number(groomNakIdx) % 27;
  const bRashi = Math.floor((bNak * 4 + (Number(bridePada) - 1)) / 9) % 12;
  const gRashi = Math.floor((gNak * 4 + (Number(groomPada) - 1)) / 9) % 12;

  const bRashiMeta = RASHI_LIST[bRashi];
  const gRashiMeta = RASHI_LIST[gRashi];

  // 1. Varna (1 pt)
  const varna = gRashiMeta.varna <= bRashiMeta.varna ? 1 : 0;

  // 2. Vashya (2 pts)
  let vashya = 1;
  if (bRashiMeta.vashya === gRashiMeta.vashya) vashya = 2;
  else if (
    (bRashiMeta.vashya === 'वनचर' && gRashiMeta.vashya === 'चतुष्पद') ||
    (gRashiMeta.vashya === 'वनचर' && bRashiMeta.vashya === 'चतुष्पद')
  ) {
    vashya = 0;
  }

  // 3. Tara (3 pts)
  const t1 = ((gNak - bNak + 27) % 27) % 9;
  const t2 = ((bNak - gNak + 27) % 27) % 9;
  const badTaras = [2, 4, 6]; // 3rd Vipat, 5th Pratyak, 7th Naidhana
  const taraGood1 = !badTaras.includes(t1);
  const taraGood2 = !badTaras.includes(t2);
  const tara = taraGood1 && taraGood2 ? 3 : taraGood1 || taraGood2 ? 1.5 : 0;

  // 4. Yoni (4 pts)
  const y1 = NAK_YONI[bNak];
  const y2 = NAK_YONI[gNak];
  const enemyPairs = [
    [0, 8], [1, 13], [2, 11], [3, 12], [4, 10], [5, 6], [7, 9]
  ];
  const isEnemyYoni = enemyPairs.some(([a, b]) => (y1 === a && y2 === b) || (y1 === b && y2 === a));
  const yoni = y1 === y2 ? 4 : isEnemyYoni ? 0 : 2.5;

  // 5. Graha Maitri (5 pts)
  const r1 = PLANET_REL[gRashiMeta.lordIdx][bRashiMeta.lordIdx];
  const r2 = PLANET_REL[bRashiMeta.lordIdx][gRashiMeta.lordIdx];
  let maitri = 3;
  if (gRashiMeta.lordIdx === bRashiMeta.lordIdx || (r1 === 1 && r2 === 1)) maitri = 5;
  else if ((r1 === 1 && r2 === 0) || (r1 === 0 && r2 === 1)) maitri = 4;
  else if (r1 === 0 && r2 === 0) maitri = 3;
  else if ((r1 === 1 && r2 === -1) || (r1 === -1 && r2 === 1)) maitri = 1;
  else maitri = 0;

  // 6. Gana (6 pts)
  const g1 = NAK_GANA[gNak];
  const g2 = NAK_GANA[bNak];
  let gana = 0;
  if (g1 === g2) gana = 6;
  else if ((g1 === 0 && g2 === 1) || (g1 === 1 && g2 === 0)) gana = 5;
  else if (g1 === 2 && g2 === 1) gana = 1;
  else gana = 0;

  // 7. Bhakoot (7 pts)
  const rDiff = ((gRashi - bRashi + 12) % 12) + 1; // 1..12
  const badBhakoot = [2, 12, 5, 9, 6, 8].includes(rDiff);
  const bhakoot = badBhakoot ? 0 : 7;

  // 8. Nadi (8 pts)
  const n1 = NAK_NADI[gNak];
  const n2 = NAK_NADI[bNak];
  const nadi = n1 === n2 ? 0 : 8;

  const total = varna + vashya + tara + yoni + maitri + gana + bhakoot + nadi;

  let verdict = 'उत्तम मिलान (अत्यंत शुभ)';
  if (total < 18) verdict = '१८ से कम गुण — विद्वान ज्योतिषी से परामर्श लें';
  else if (total < 24) verdict = 'मध्यम मिलान (स्वीकार्य)';
  else if (total < 30) verdict = 'श्रेष्ठ मिलान (शुभ)';

  return {
    total,
    max: 36,
    verdict,
    brideRashi: bRashiMeta.nameHi,
    groomRashi: gRashiMeta.nameHi,
    nadiDosha: nadi === 0,
    bhakootDosha: bhakoot === 0,
    kootas: [
      { name: 'वर्ण', score: varna, max: 1 },
      { name: 'वश्य', score: vashya, max: 2 },
      { name: 'तारा', score: tara, max: 3 },
      { name: 'योनि', score: yoni, max: 4 },
      { name: 'ग्रह मैत्री', score: maitri, max: 5 },
      { name: 'गण', score: gana, max: 6 },
      { name: 'भकूट', score: bhakoot, max: 7 },
      { name: 'नाड़ी', score: nadi, max: 8 }
    ]
  };
}

/**
 * 3. Personal Daily Tarabalam & Chandrabalam Score
 */
const TARA_NAMES = [
  { name: 'जन्म तारा', auspicious: true, quality: 'neutral' },
  { name: 'सम्पत् तारा', auspicious: true, quality: 'best' },
  { name: 'विपत् तारा', auspicious: false, quality: 'bad' },
  { name: 'क्षेम तारा', auspicious: true, quality: 'good' },
  { name: 'प्रत्यक् तारा', auspicious: false, quality: 'bad' },
  { name: 'साधक तारा', auspicious: true, quality: 'best' },
  { name: 'नैधन तारा', auspicious: false, quality: 'bad' },
  { name: 'मित्र तारा', auspicious: true, quality: 'good' },
  { name: 'परम मित्र तारा', auspicious: true, quality: 'best' }
];

export function getPersonalDailyScore(janmaNakIdx, janmaRashiIdx, todayNakIdx, todayRashiIdx) {
  const taraOffset = ((todayNakIdx - janmaNakIdx + 27) % 27) % 9;
  const taraMeta = TARA_NAMES[taraOffset];

  const chandraHouse = ((todayRashiIdx - janmaRashiIdx + 12) % 12) + 1; // 1..12
  const chandraGood = [1, 3, 6, 7, 10, 11].includes(chandraHouse);

  return {
    taraName: taraMeta.name,
    taraAuspicious: taraMeta.auspicious,
    taraQuality: taraMeta.quality,
    chandraHouse,
    chandraAuspicious: chandraGood,
    isOverallFavorable: taraMeta.auspicious && chandraGood
  };
}

/**
 * 4. Disha Shool (Weekday Travel Direction Restriction & Parihara Remedy)
 */
const DISHA_SHOOL_BY_DOW = [
  { dir: 'पश्चिम दिशा', parihara: 'दलियां या घी खाकर यात्रा प्रारंभ करें' }, // Sunday
  { dir: 'पूर्व दिशा', parihara: 'दर्पण देखकर या दूध पीकर प्रस्थान करें' },     // Monday
  { dir: 'उत्तर दिशा', parihara: 'गुड़ खाकर यात्रा प्रारंभ करें' },             // Tuesday
  { dir: 'उत्तर दिशा', parihara: 'तिल या धनिया खाकर प्रस्थान करें' },          // Wednesday
  { dir: 'दक्षिण दिशा', parihara: 'दही या जीरा खाकर यात्रा करें' },            // Thursday
  { dir: 'पश्चिम दिशा', parihara: 'जौ या दही खाकर यात्रा प्रारंभ करें' },      // Friday
  { dir: 'पूर्व दिशा', parihara: 'अदरक या उड़द खाकर प्रस्थान करें' }            // Saturday
];

export function getDishaShool(dow) {
  return DISHA_SHOOL_BY_DOW[dow % 7] || DISHA_SHOOL_BY_DOW[0];
}