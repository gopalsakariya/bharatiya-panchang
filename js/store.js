import { CONFIG, INDIAN_CITIES } from './config.js';
import {
  getLocalTodayISO,
  normalizeISO,
  translateMonth,
  getShortHindiMonth,
  splitNotes
} from './utils.js';

const THEME_META_COLORS = {
  dark: '#0b0d12',
  bhagwa: '#fff7ea',
  light: '#f5f7fa'
};

const CUSTOM_API_KEY = 'bp_custom_api_url_v3';
const MERGED_EVENTS_KEY = 'bp_merged_events_v3';

class PanchangStore {
  constructor() {
    this.rows = [];
    this.months = [];
    this.festivals = [];
    this.byDate = new Map();
    this.todayISO = getLocalTodayISO();
    this.selectedMonthIndex = 0;

    this.status = 'loading';
    this.lastUpdated = localStorage.getItem(CONFIG.STORAGE_KEYS.UPDATED_AT) || '';
    this.errorMessage = '';
    this.customApiUrl = localStorage.getItem(CUSTOM_API_KEY) || '';
    this.mergedEventsMap = this._loadMergedEvents();

    this.theme = localStorage.getItem(CONFIG.STORAGE_KEYS.THEME) || 'dark';
    this.lang = localStorage.getItem(CONFIG.STORAGE_KEYS.LANG) || 'hi';
    this.useDevanagariDigits = localStorage.getItem(CONFIG.STORAGE_KEYS.NUMERALS) !== 'en';
    this.location = this._loadLocation();
    this.bookmarks = this._loadBookmarks();

    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(event = 'update') {
    this.listeners.forEach((fn) => fn(event, this));
  }

  _loadMergedEvents() {
    try {
      const parsed = JSON.parse(localStorage.getItem(MERGED_EVENTS_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  /**
   * Merge community/personal CSV or JSON rows onto existing sheet dates without overwriting the base sheet
   */
  mergeCustomEvents(rawRows) {
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      throw new Error('फाइल में वैध दिनांक व विवरण नहीं मिले');
    }

    let mergedCount = 0;
    rawRows.forEach((raw) => {
      const iso = normalizeISO(raw.GregorianDate || raw.date || raw.Date || '');
      const title = String(raw.Notes || raw.Title || raw.Event || raw.title || '').trim();
      if (!iso || !title) return;

      const existing = Array.isArray(this.mergedEventsMap[iso]) ? this.mergedEventsMap[iso] : [];
      if (!existing.includes(title)) {
        this.mergedEventsMap[iso] = [...existing, title];
        mergedCount += 1;
      }
    });

    if (mergedCount === 0) {
      throw new Error('मर्ज करने के लिए कोई नई प्रविष्टि नहीं मिली');
    }

    localStorage.setItem(MERGED_EVENTS_KEY, JSON.stringify(this.mergedEventsMap));

    const cachedRaw = localStorage.getItem(CONFIG.STORAGE_KEYS.DATA);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      const keepMonth = this.selectedMonthIndex;
      this._hydrate(parsed);
      if (keepMonth < this.months.length) this.selectedMonthIndex = keepMonth;
      this.notify('ready');
    }
    return mergedCount;
  }

  clearMergedEvents() {
    this.mergedEventsMap = {};
    localStorage.removeItem(MERGED_EVENTS_KEY);
    const cachedRaw = localStorage.getItem(CONFIG.STORAGE_KEYS.DATA);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      const keepMonth = this.selectedMonthIndex;
      this._hydrate(parsed);
      if (keepMonth < this.months.length) this.selectedMonthIndex = keepMonth;
      this.notify('ready');
    }
  }

  getActiveApiUrl() {
    return this.customApiUrl && this.customApiUrl.trim() ? this.customApiUrl.trim() : CONFIG.API_URL;
  }

  async setCustomApiUrl(url) {
    const clean = String(url || '').trim();
    this.customApiUrl = clean;
    if (clean) {
      localStorage.setItem(CUSTOM_API_KEY, clean);
    } else {
      localStorage.removeItem(CUSTOM_API_KEY);
    }
    return this.syncFromNetwork(false, null);
  }

  importCustomRows(rawRows) {
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      throw new Error('फाइल में वैध पंचांग पंक्तियाँ नहीं मिलीं');
    }
    const rawStr = JSON.stringify(rawRows);
    const nowStamp = new Date().toISOString();
    localStorage.setItem(CONFIG.STORAGE_KEYS.DATA, rawStr);
    localStorage.setItem(CONFIG.STORAGE_KEYS.UPDATED_AT, nowStamp);
    this.lastUpdated = nowStamp;
    this.status = 'live';
    this.errorMessage = '';
    this._hydrate(rawRows);
    this.jumpToDate(this.todayISO, false);
    this.notify('ready');
    return rawRows.length;
  }

  refreshTodayBoundary(shouldNotify = true) {
    const freshToday = getLocalTodayISO();
    if (freshToday !== this.todayISO) {
      this.todayISO = freshToday;
      this.rows.forEach((row) => {
        row.isToday = row.isoDate === freshToday;
        row.isPast = Boolean(row.isoDate && row.isoDate < freshToday);
      });
      if (shouldNotify) this.notify('ready');
      return true;
    }
    return false;
  }

  _loadLocation() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.LOCATION) || 'null');
      if (saved && typeof saved.lat === 'number' && typeof saved.lng === 'number') {
        return saved;
      }
    } catch {
      // ignore invalid storage
    }
    return INDIAN_CITIES[0];
  }

  setLocation(locObj) {
    if (!locObj || typeof locObj.lat !== 'number' || typeof locObj.lng !== 'number') return;
    this.location = locObj;
    localStorage.setItem(CONFIG.STORAGE_KEYS.LOCATION, JSON.stringify(locObj));
    this.notify('location');
  }

  setLanguage(langCode) {
    const valid = ['hi', 'gu', 'en'].includes(langCode) ? langCode : 'hi';
    this.lang = valid;
    document.documentElement.setAttribute('lang', valid);
    localStorage.setItem(CONFIG.STORAGE_KEYS.LANG, valid);
    this.notify('lang');
  }

  _loadBookmarks() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.BOOKMARKS) || '[]');
      return new Set(Array.isArray(saved) ? saved : []);
    } catch {
      return new Set();
    }
  }

  reloadBookmarks() {
    this.bookmarks = this._loadBookmarks();
    this.notify('bookmarks');
  }

  toggleBookmark(isoDate) {
    if (!isoDate) return false;
    let added = false;
    if (this.bookmarks.has(isoDate)) {
      this.bookmarks.delete(isoDate);
    } else {
      this.bookmarks.add(isoDate);
      added = true;
    }
    localStorage.setItem(CONFIG.STORAGE_KEYS.BOOKMARKS, JSON.stringify([...this.bookmarks]));
    this.notify('bookmarks');
    return added;
  }

  isBookmarked(isoDate) {
    return this.bookmarks.has(isoDate);
  }

  applyTheme(themeName = this.theme) {
    const valid = ['dark', 'bhagwa', 'light'].includes(themeName) ? themeName : 'dark';
    this.theme = valid;
    document.documentElement.setAttribute('data-theme', valid);
    localStorage.setItem(CONFIG.STORAGE_KEYS.THEME, valid);

    const meta = document.getElementById('themeColorMeta');
    if (meta) meta.setAttribute('content', THEME_META_COLORS[valid]);
    this.notify('theme');
  }

  cycleTheme() {
    const order = ['dark', 'bhagwa', 'light'];
    const next = order[(order.indexOf(this.theme) + 1) % order.length];
    this.applyTheme(next);
    return next;
  }

  setDevanagariDigits(enabled) {
    this.useDevanagariDigits = Boolean(enabled);
    localStorage.setItem(CONFIG.STORAGE_KEYS.NUMERALS, enabled ? 'hi' : 'en');
    this.notify('numerals');
  }

  setSelectedMonth(index) {
    if (index >= 0 && index < this.months.length) {
      this.selectedMonthIndex = index;
      this.notify('month');
    }
  }

  async init() {
    this.applyTheme(this.theme);
    document.documentElement.setAttribute('lang', this.lang);
    this.todayISO = getLocalTodayISO();

    const cachedRaw = localStorage.getItem(CONFIG.STORAGE_KEYS.DATA);
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this._hydrate(parsed);
          this.status = navigator.onLine ? 'cached' : 'offline';
          this.jumpToDate(this.todayISO, false);
          this.notify('ready');
        }
      } catch {
        localStorage.removeItem(CONFIG.STORAGE_KEYS.DATA);
      }
    }

    await this.syncFromNetwork(Boolean(cachedRaw), cachedRaw);
  }

  async syncFromNetwork(hasCached = false, previousRaw = null) {
    try {
      const response = await fetch(this.getActiveApiUrl(), { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const freshData = await response.json();
      if (!Array.isArray(freshData) || freshData.length === 0) {
        throw new Error('शीट में डेटा उपलब्ध नहीं है');
      }

      const freshRaw = JSON.stringify(freshData);
      const nowStamp = new Date().toISOString();

      localStorage.setItem(CONFIG.STORAGE_KEYS.DATA, freshRaw);
      localStorage.setItem(CONFIG.STORAGE_KEYS.UPDATED_AT, nowStamp);
      this.lastUpdated = nowStamp;
      this.status = 'live';
      this.errorMessage = '';

      if (!hasCached || freshRaw !== previousRaw) {
        const keepMonth = hasCached ? this.selectedMonthIndex : null;
        this._hydrate(freshData);
        if (keepMonth !== null && keepMonth < this.months.length) {
          this.selectedMonthIndex = keepMonth;
        } else {
          this.jumpToDate(this.todayISO, false);
        }
        this.notify('ready');
      } else {
        this.notify('status');
      }
      return true;
    } catch (err) {
      if (this.rows.length === 0) {
        try {
          const backupRes = await fetch(CONFIG.BACKUP_URL);
          if (backupRes.ok) {
            const backupData = await backupRes.json();
            if (Array.isArray(backupData) && backupData.length > 0) {
              this._hydrate(backupData);
              this.jumpToDate(this.todayISO, false);
              this.status = 'backup';
              this.errorMessage = '';
              this.notify('ready');
              return true;
            }
          }
        } catch {
          // backup also unavailable
        }
      }

      this.errorMessage = err.message || 'Network error';
      this.status = this.rows.length > 0 ? 'offline' : 'error';
      this.notify('status');
      return false;
    }
  }

  clearCache() {
    localStorage.removeItem(CONFIG.STORAGE_KEYS.DATA);
    localStorage.removeItem(CONFIG.STORAGE_KEYS.UPDATED_AT);
    this.lastUpdated = '';
  }

  _hydrate(rawRows) {
    this.todayISO = getLocalTodayISO();
    this.rows = [];
    this.months = [];
    this.festivals = [];
    this.byDate.clear();

    let currentMonthObj = null;

    rawRows.forEach((raw, idx) => {
      const mName = String(raw.MonthName || '').trim();
      const vYear = String(raw.VikramYear || '').trim();
      const isoDate = normalizeISO(raw.GregorianDate);

      if (!currentMonthObj || currentMonthObj.name !== mName || currentMonthObj.year !== vYear) {
        currentMonthObj = {
          index: this.months.length,
          name: mName,
          nameHi: translateMonth(mName),
          shortHi: getShortHindiMonth(mName),
          year: vYear,
          kaliYuga: String(raw.KaliYugaYear || '').trim(),
          monthIndexNum: String(raw.MonthIndex || '').trim(),
          ritu: String(raw.RituName || '').trim(),
          startIndex: idx,
          rows: [],
          festivalCount: 0
        };
        this.months.push(currentMonthObj);
      }

      const n1 = raw.Notes ? String(raw.Notes).trim() : '';
      const n2 = raw.Notes2 ? String(raw.Notes2).trim() : '';
      const extraMerged = Array.isArray(this.mergedEventsMap[isoDate]) ? this.mergedEventsMap[isoDate] : [];
      const baseItems = splitNotes([n1, n2].filter(Boolean).join(', '));
      const noteItems = [...new Set([...baseItems, ...extraMerged])];
      const combinedNotes = noteItems.join(', ');

      const entry = {
        id: idx,
        monthIndex: currentMonthObj.index,
        monthName: mName,
        monthHi: currentMonthObj.nameHi,
        vikramYear: vYear,
        kaliYuga: currentMonthObj.kaliYuga,
        ritu: String(raw.RituName || currentMonthObj.ritu || '').trim(),
        tithi: String(raw.Tithi || '').trim(),
        isSplitTithi: String(raw.Tithi || '').includes(','),
        weekday: String(raw.Weekday || '').trim(),
        isoDate,
        combinedNotes,
        noteItems,
        hasFestival: noteItems.length > 0,
        isToday: isoDate === this.todayISO,
        isPast: Boolean(isoDate && isoDate < this.todayISO)
      };

      this.rows.push(entry);
      currentMonthObj.rows.push(entry);

      if (isoDate) {
        this.byDate.set(isoDate, entry);
      }

      if (entry.hasFestival) {
        currentMonthObj.festivalCount += 1;
        this.festivals.push(entry);
      }
    });
  }

  getTodayRow() {
    return this.byDate.get(this.todayISO) || this.rows[0] || null;
  }

  getMonth(index = this.selectedMonthIndex) {
    return this.months[index] || this.months[0] || null;
  }

  jumpToDate(isoDate, shouldNotify = true) {
    const match = this.byDate.get(normalizeISO(isoDate));
    if (match) {
      this.selectedMonthIndex = match.monthIndex;
    } else {
      this.selectedMonthIndex = 0;
    }
    if (shouldNotify) this.notify('month');
    return match || null;
  }

  /**
   * Returns festivals strictly within the current Hindu month
   */
  getUpcomingFestivals(limit = 10) {
    const todayRow = this.getTodayRow();
    const currentMonth = todayRow ? this.getMonth(todayRow.monthIndex) : null;
    if (!currentMonth) return [];
    return currentMonth.rows.filter((r) => r.hasFestival).slice(0, limit);
  }
}

export const store = new PanchangStore();