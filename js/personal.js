import { CONFIG } from './config.js';
import { getLocalTodayISO } from './utils.js';

export const FAMILY_EVENT_TYPES = {
  birthday: { id: 'birthday', label: 'जन्म तिथि', icon: 'cake', color: '#38bdf8' },
  anniversary: { id: 'anniversary', label: 'विवाह वर्षगाँठ', icon: 'heart', color: '#f472b6' },
  punyatithi: { id: 'punyatithi', label: 'पुण्यतिथि / श्राद्ध', icon: 'flame', color: '#fbbf24' },
  other: { id: 'other', label: 'अन्य विशेष', icon: 'star', color: '#a78bfa' }
};

const DEFAULT_MALA = {
  beads: 0,
  malasToday: 0,
  totalMalas: 0,
  lastDate: '',
  streak: 0,
  mantra: 'ॐ नमः शिवाय'
};

function safeReadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

class PersonalStore {
  constructor() {
    this.familyEvents = this._loadFamilyEvents();
    this.notes = this._loadNotes();
    this.vratLog = new Set(this._loadVratLog());
    this.mala = this._loadMala();
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(area = 'personal') {
    this.listeners.forEach((fn) => fn(area, this));
  }

  // --- FAMILY TITHI EVENTS (Recurring every Hindu Year) ---
  _loadFamilyEvents() {
    const list = safeReadJSON(CONFIG.STORAGE_KEYS.FAMILY_EVENTS, []);
    return Array.isArray(list) ? list : [];
  }

  _saveFamilyEvents() {
    localStorage.setItem(CONFIG.STORAGE_KEYS.FAMILY_EVENTS, JSON.stringify(this.familyEvents));
    this.notify('family');
  }

  addFamilyEvent({ title, type = 'birthday', monthHi, tithi, note = '' }) {
    const cleanTitle = String(title || '').trim();
    const cleanMonth = String(monthHi || '').trim();
    const cleanTithi = String(tithi || '').trim();
    if (!cleanTitle || !cleanMonth || !cleanTithi) return null;

    const item = {
      id: `ft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      type: FAMILY_EVENT_TYPES[type] ? type : 'other',
      monthHi: cleanMonth,
      tithi: cleanTithi,
      note: String(note || '').trim(),
      createdAt: new Date().toISOString()
    };

    this.familyEvents.push(item);
    this._saveFamilyEvents();
    return item;
  }

  deleteFamilyEvent(id) {
    this.familyEvents = this.familyEvents.filter((e) => e.id !== id);
    this._saveFamilyEvents();
  }

  /**
   * Match recurring Family Tithis against any Panchang row
   */
  getFamilyEventsForRow(row) {
    if (!row || this.familyEvents.length === 0) return [];
    const rowMonthBase = String(row.monthHi || '').replace(/^अधिक\s*/u, '').trim();
    const rowTithis = String(row.tithi || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    return this.familyEvents.filter((ev) => {
      const evMonthBase = String(ev.monthHi || '').replace(/^अधिक\s*/u, '').trim();
      const monthMatches = ev.monthHi === row.monthHi || evMonthBase === rowMonthBase;
      const tithiMatches = rowTithis.includes(String(ev.tithi).trim());
      return monthMatches && tithiMatches;
    });
  }

  // --- PERSONAL DATE NOTES ---
  _loadNotes() {
    const obj = safeReadJSON(CONFIG.STORAGE_KEYS.PERSONAL_NOTES, {});
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  }

  getNote(isoDate) {
    return isoDate ? this.notes[isoDate] || '' : '';
  }

  hasNote(isoDate) {
    return Boolean(this.getNote(isoDate).trim());
  }

  setNote(isoDate, text) {
    if (!isoDate) return;
    const clean = String(text || '').trim();
    if (clean) {
      this.notes[isoDate] = clean;
    } else {
      delete this.notes[isoDate];
    }
    localStorage.setItem(CONFIG.STORAGE_KEYS.PERSONAL_NOTES, JSON.stringify(this.notes));
    this.notify('notes');
  }

  getAllNotesList() {
    return Object.entries(this.notes)
      .map(([isoDate, text]) => ({ isoDate, text }))
      .sort((a, b) => a.isoDate.localeCompare(b.isoDate));
  }

  // --- VRAT / EKADASHI TRACKER ---
  _loadVratLog() {
    const list = safeReadJSON(CONFIG.STORAGE_KEYS.VRAT_LOG, []);
    return Array.isArray(list) ? list : [];
  }

  isVratDone(isoDate) {
    return this.vratLog.has(isoDate);
  }

  toggleVrat(isoDate) {
    if (!isoDate) return false;
    let added = false;
    if (this.vratLog.has(isoDate)) {
      this.vratLog.delete(isoDate);
    } else {
      this.vratLog.add(isoDate);
      added = true;
    }
    localStorage.setItem(CONFIG.STORAGE_KEYS.VRAT_LOG, JSON.stringify([...this.vratLog]));
    this.notify('vrat');
    return added;
  }

  // --- 108-BEAD JAP MALA COUNTER ---
  _loadMala() {
    const saved = safeReadJSON(CONFIG.STORAGE_KEYS.JAP_MALA, DEFAULT_MALA);
    const merged = { ...DEFAULT_MALA, ...(saved || {}) };
    const today = getLocalTodayISO();
    if (merged.lastDate && merged.lastDate !== today) {
      merged.malasToday = 0;
    }
    return merged;
  }

  _saveMala() {
    localStorage.setItem(CONFIG.STORAGE_KEYS.JAP_MALA, JSON.stringify(this.mala));
    this.notify('mala');
  }

  setMantra(mantra) {
    const clean = String(mantra || '').trim();
    if (!clean) return;
    this.mala.mantra = clean;
    this._saveMala();
  }

  incrementBead() {
    const today = getLocalTodayISO();
    if (this.mala.lastDate !== today) {
      // Check if yesterday was active to continue streak
      const prev = this.mala.lastDate ? new Date(`${this.mala.lastDate}T12:00:00`) : null;
      const now = new Date(`${today}T12:00:00`);
      const diffDays = prev ? Math.round((now - prev) / 86400000) : 99;
      this.mala.streak = diffDays === 1 ? (this.mala.streak || 0) + 1 : 1;
      this.mala.malasToday = 0;
      this.mala.lastDate = today;
    }

    let completedMala = false;
    this.mala.beads += 1;

    if (this.mala.beads >= 108) {
      this.mala.beads = 0;
      this.mala.malasToday += 1;
      this.mala.totalMalas += 1;
      completedMala = true;
      if (navigator.vibrate) navigator.vibrate([80, 50, 120]);
    } else if (navigator.vibrate) {
      navigator.vibrate(18);
    }

    this._saveMala();
    return { ...this.mala, completedMala };
  }

  resetCurrentBeads() {
    this.mala.beads = 0;
    this._saveMala();
  }

  // --- FULL PERSONAL BACKUP (EXPORT / IMPORT) ---
  exportBundle() {
    return {
      app: 'Bharatiya Panchang Pro',
      version: CONFIG.APP_VERSION,
      exportedAt: new Date().toISOString(),
      bookmarks: safeReadJSON(CONFIG.STORAGE_KEYS.BOOKMARKS, []),
      familyEvents: this.familyEvents,
      personalNotes: this.notes,
      vratLog: [...this.vratLog],
      japMala: this.mala
    };
  }

  importBundle(rawJsonString) {
    const parsed = JSON.parse(rawJsonString);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('अमान्य बैकअप फाइल');
    }

    if (Array.isArray(parsed.familyEvents)) {
      this.familyEvents = parsed.familyEvents;
      localStorage.setItem(CONFIG.STORAGE_KEYS.FAMILY_EVENTS, JSON.stringify(this.familyEvents));
    }

    if (parsed.personalNotes && typeof parsed.personalNotes === 'object') {
      this.notes = parsed.personalNotes;
      localStorage.setItem(CONFIG.STORAGE_KEYS.PERSONAL_NOTES, JSON.stringify(this.notes));
    }

    if (Array.isArray(parsed.vratLog)) {
      this.vratLog = new Set(parsed.vratLog);
      localStorage.setItem(CONFIG.STORAGE_KEYS.VRAT_LOG, JSON.stringify([...this.vratLog]));
    }

    if (parsed.japMala && typeof parsed.japMala === 'object') {
      this.mala = { ...DEFAULT_MALA, ...parsed.japMala };
      localStorage.setItem(CONFIG.STORAGE_KEYS.JAP_MALA, JSON.stringify(this.mala));
    }

    if (Array.isArray(parsed.bookmarks)) {
      localStorage.setItem(CONFIG.STORAGE_KEYS.BOOKMARKS, JSON.stringify(parsed.bookmarks));
    }

    this.notify('import');
    return true;
  }
}

export const personal = new PersonalStore();