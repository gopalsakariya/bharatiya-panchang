export const CONFIG = {
  SHEET_ID: '1zL-idUMlssQN5jOIlHsAIU4HvBYqWjmBT_gPi3POBMk',
  SHEET_NAME: 'Sheet1',
  get API_URL() {
    return `https://opensheet.elk.sh/${this.SHEET_ID}/${this.SHEET_NAME}`;
  },
  BACKUP_URL: './data/backup.json',
  STORAGE_KEYS: {
    DATA: 'bp_pro_sheet_data_v1',
    UPDATED_AT: 'bp_pro_updated_at_v1',
    THEME: 'bp_pro_theme_v1',
    NUMERALS: 'bp_pro_numerals_v1',
    BOOKMARKS: 'bp_pro_bookmarks_v1',
    LOCATION: 'bp_pro_location_v1',
    LANG: 'bp_pro_lang_v1',
    FAMILY_EVENTS: 'bp_pro_family_tithi_v1',
    PERSONAL_NOTES: 'bp_pro_personal_notes_v1',
    JAP_MALA: 'bp_pro_jap_mala_v1',
    VRAT_LOG: 'bp_pro_vrat_log_v1'
  },
  APP_VERSION: '3.0.0'
};

export const INDIAN_CITIES = [
  { id: 'ahmedabad', name: 'अहमदाबाद', nameEn: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
  { id: 'rajkot', name: 'राजकोट / मोरबी', nameEn: 'Rajkot / Morbi', lat: 22.8173, lng: 70.8377 },
  { id: 'surat', name: 'सूरत', nameEn: 'Surat', lat: 21.1702, lng: 72.8311 },
  { id: 'vadodara', name: 'वडोदरा', nameEn: 'Vadodara', lat: 22.3072, lng: 73.1812 },
  { id: 'delhi', name: 'नई दिल्ली', nameEn: 'New Delhi', lat: 28.6139, lng: 77.2090 },
  { id: 'mumbai', name: 'मुंबई', nameEn: 'Mumbai', lat: 19.0760, lng: 72.8777 },
  { id: 'pune', name: 'पुणे', nameEn: 'Pune', lat: 18.5204, lng: 73.8567 },
  { id: 'jaipur', name: 'जयपुर', nameEn: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { id: 'ujjain', name: 'उज्जैन (महाकाल)', nameEn: 'Ujjain', lat: 23.1765, lng: 75.7885 },
  { id: 'varanasi', name: 'वाराणसी (काशी)', nameEn: 'Varanasi', lat: 25.3176, lng: 82.9739 },
  { id: 'ayodhya', name: 'अयोध्या', nameEn: 'Ayodhya', lat: 26.7922, lng: 82.1998 },
  { id: 'bengaluru', name: 'बेंगलुरु', nameEn: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { id: 'kolkata', name: 'कोलकाता', nameEn: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { id: 'chennai', name: 'चेन्नई', nameEn: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { id: 'hyderabad', name: 'हैदराबाद', nameEn: 'Hyderabad', lat: 17.3850, lng: 78.4867 }
];

// Ordered longest-first so "Chaitra" matches before "Chaitr"
export const MONTH_TRANSLATIONS = [
  ['Marghashirshy', 'मार्गशीर्ष'],
  ['Margashirsha', 'मार्गशीर्ष'],
  ['Bhadrapada', 'भाद्रपद'],
  ['Bhadrapad', 'भाद्रपद'],
  ['Phalguna', 'फाल्गुन'],
  ['Phalgun', 'फाल्गुन'],
  ['Vaisakha', 'वैशाख'],
  ['Vaisakh', 'वैशाख'],
  ['Vaishakh', 'वैशाख'],
  ['Jyeshtha', 'ज्येष्ठ'],
  ['Jyeshth', 'ज्येष्ठ'],
  ['Shravana', 'श्रावण'],
  ['Shravan', 'श्रावण'],
  ['Ashadha', 'आषाढ़'],
  ['Ashadh', 'आषाढ़'],
  ['Ashvina', 'आश्विन'],
  ['Ashvin', 'आश्विन'],
  ['Kartika', 'कार्तिक'],
  ['Kartik', 'कार्तिक'],
  ['Chaitra', 'चैत्र'],
  ['Chaitr', 'चैत्र'],
  ['Pausha', 'पौष'],
  ['Paush', 'पौष'],
  ['Magha', 'माघ'],
  ['Magh', 'माघ'],
  ['Adhik', 'अधिक']
];

export const MONTH_SHORT_HI = {
  'चैत्र': 'चैत्र',
  'वैशाख': 'वैशाख',
  'ज्येष्ठ': 'ज्येष्ठ',
  'आषाढ़': 'आषाढ़',
  'श्रावण': 'श्रावण',
  'भाद्रपद': 'भाद्र',
  'आश्विन': 'आश्विन',
  'कार्तिक': 'कार्तिक',
  'मार्गशीर्ष': 'मार्ग',
  'पौष': 'पौष',
  'माघ': 'माघ',
  'फाल्गुन': 'फाल्गुन'
};

export const WEEKDAYS = [
  { key: 'Sunday', short: 'रवि', full: 'रविवार', eng: 'Sun' },
  { key: 'Monday', short: 'सोम', full: 'सोमवार', eng: 'Mon' },
  { key: 'Tuesday', short: 'मंगल', full: 'मंगलवार', eng: 'Tue' },
  { key: 'Wednesday', short: 'बुध', full: 'बुधवार', eng: 'Wed' },
  { key: 'Thursday', short: 'गुरु', full: 'गुरुवार', eng: 'Thu' },
  { key: 'Friday', short: 'शुक्र', full: 'शुक्रवार', eng: 'Fri' },
  { key: 'Saturday', short: 'शनि', full: 'शनिवार', eng: 'Sat' }
];

export const ROUTES = [
  { id: 'calendar', path: '#/calendar', label: 'कैलेंडर', fullLabel: 'मासिक पंचांग', icon: 'calendar-days' },
  { id: 'today', path: '#/today', label: 'आज', fullLabel: 'आज का पंचांग', icon: 'sun' },
  { id: 'festivals', path: '#/festivals', label: 'पर्व', fullLabel: 'पर्व एवं व्रत', icon: 'sparkles' },
  { id: 'tools', path: '#/tools', label: 'साधन', fullLabel: 'साधन, माला व परिवार तिथि', icon: 'compass' },
  { id: 'settings', path: '#/settings', label: 'सेटिंग्स', fullLabel: 'सेटिंग्स एवं ऑफलाइन', icon: 'sliders-horizontal' }
];

export const UI_STRINGS = {
  hi: {
    brand: 'भारतीय पंचांग',
    nav: {
      calendar: 'कैलेंडर',
      calendarFull: 'मासिक पंचांग',
      today: 'आज',
      todayFull: 'आज का पंचांग',
      festivals: 'पर्व',
      festivalsFull: 'पर्व एवं व्रत',
      tools: 'साधन',
      toolsFull: 'कनवर्टर, माला व परिवार',
      settings: 'सेटिंग्स',
      settingsFull: 'सेटिंग्स व ऑफलाइन'
    }
  },
  gu: {
    brand: 'ભારતીય પંચાંગ',
    nav: {
      calendar: 'કેલેન્ડર',
      calendarFull: 'માસિક પંચાંગ',
      today: 'આજ',
      todayFull: 'આજનું પંચાંગ',
      festivals: 'તહેવાર',
      festivalsFull: 'તહેવાર અને વ્રત',
      tools: 'સાધનો',
      toolsFull: 'કન્વર્ટર, માળા અને પરિવાર',
      settings: 'સેટિંગ્સ',
      settingsFull: 'સેટિંગ્સ અને ઓફલાઇન'
    }
  },
  en: {
    brand: 'Bharatiya Panchang',
    nav: {
      calendar: 'Calendar',
      calendarFull: 'Monthly Panchang',
      today: 'Today',
      todayFull: "Today's Panchang",
      festivals: 'Festivals',
      festivalsFull: 'Festivals & Vrat',
      tools: 'Tools',
      toolsFull: 'Tools, Mala & Family',
      settings: 'Settings',
      settingsFull: 'Settings & Offline'
    }
  }
};