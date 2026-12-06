import { CONFIG } from './config.js';
import { getLocalTodayISO } from './utils.js';
import { playBeadClick, playTempleBell } from './audio.js';

export const FAMILY_EVENT_TYPES = {
  birthday: { id: 'birthday', label: 'जन्म तिथि', color: '#38bdf8' },
  anniversary: { id: 'anniversary', label: 'विवाह वर्षगाँठ', color: '#34d399' },
  punyatithi: { id: 'punyatithi', label: 'पुण्यतिथि / श्राद्ध', color: '#c084fc' },
  other: { id: 'other', label: 'अन्य पारिवारिक तिथि', color: '#fbbf24' }
};

const KEYS = {
  NOTES: CONFIG.STORAGE_KEYS?.NOTES || 'bp_notes_v3',
  FAMILY: CONFIG.STORAGE_KEYS?.FAMILY || 'bp_family_v3',
  VRAT: CONFIG.STORAGE_KEYS?.VRAT || 'bp_vrat_v3',
  MALA: CONFIG.STORAGE_KEYS?.MALA || 'bp_mala_v3',
  NOTIF: CONFIG.STORAGE_KEYS?.NOTIF || 'bp_notif_v3',
  JANMA: 'bp_janma_profile_v3'
};

function stripAdhikPrefix(monthHi) {
  return String(monthHi || '').replace(/^अधिक\s*/u, '').trim();
}

class PersonalStore {
  constructor() {
    this.notes = this._loadObj(KEYS.NOTES);
    this.familyEvents = this._loadArr(KEYS.FAMILY);
    this.vratLog = new Set(this._loadArr(KEYS.VRAT));
    this.mala = this._loadMala();
    this.notifications = this._loadNotifications();
    this.janmaProfile = this._loadJanmaProfile();
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(area = 'all') {
    this.listeners.forEach((fn) => fn(area, this));
  }

  _loadObj(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  _loadArr(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  _loadMala() {
    const today = getLocalTodayISO();
    const defaults = {
      beads: 0,
      targetBeads: 108,
      malasToday: 0,
      totalMalas: 0,
      streak: 0,
      lastDate: today,
      mantra: 'ॐ नमः शिवाय',
      soundEnabled: true,
      history: {}
    };

    try {
      const saved = JSON.parse(localStorage.getItem(KEYS.MALA) || 'null');
      if (!saved || typeof saved !== 'object') return defaults;

      const merged = {
        ...defaults,
        ...saved,
        targetBeads: Number(saved.targetBeads) || 108,
        history: saved.history && typeof saved.history === 'object' ? saved.history : {}
      };

      if (merged.lastDate !== today) {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yISO = getLocalTodayISO(yesterday);
        if (merged.lastDate !== yISO && merged.malasToday === 0) {
          merged.streak = 0;
        }
        merged.malasToday = 0;
        merged.lastDate = today;
      }
      return merged;
    } catch {
      return defaults;
    }
  }

  _saveMala() {
    localStorage.setItem(KEYS.MALA, JSON.stringify(this.mala));
  }

  _loadNotifications() {
    const defaults = {
      enabled: false,
      hour: 6,
      minute: 0,
      lastNotifiedDate: ''
    };
    try {
      const saved = JSON.parse(localStorage.getItem(KEYS.NOTIF) || 'null');
      return saved && typeof saved === 'object' ? { ...defaults, ...saved } : defaults;
    } catch {
      return defaults;
    }
  }

  setNotificationPrefs(patch) {
    this.notifications = { ...this.notifications, ...patch };
    localStorage.setItem(KEYS.NOTIF, JSON.stringify(this.notifications));
    this.notify('notifications');
  }

  // --- PERSONAL JANMA NAKSHATRA & RASHI (FOR DAILY TARABALAM / CHANDRABALAM) ---
  _loadJanmaProfile() {
    const defaults = {
      enabled: false,
      name: '',
      birthDate: '',
      birthTime: '12:00',
      placeName: 'अहमदाबाद',
      lat: 23.0225,
      lng: 72.5714,
      nakshatraIndex: 0,
      nakshatraName: 'अश्विनी',
      pada: 1,
      rashiIndex: 0,
      rashiName: 'मेष'
    };
    try {
      const saved = JSON.parse(localStorage.getItem(KEYS.JANMA) || 'null');
      return saved && typeof saved === 'object' ? { ...defaults, ...saved } : defaults;
    } catch {
      return defaults;
    }
  }

  setJanmaProfile(patch) {
    this.janmaProfile = { ...this.janmaProfile, ...patch, enabled: true };
    localStorage.setItem(KEYS.JANMA, JSON.stringify(this.janmaProfile));
    this.notify('janma');
  }

  clearJanmaProfile() {
    this.janmaProfile = { ...this.janmaProfile, enabled: false };
    localStorage.setItem(KEYS.JANMA, JSON.stringify(this.janmaProfile));
    this.notify('janma');
  }

  // --- PERSONAL DATE NOTES ---
  getNote(isoDate) {
    return this.notes[isoDate] || '';
  }

  hasNote(isoDate) {
    return Boolean(this.notes[isoDate] && this.notes[isoDate].trim());
  }

  setNote(isoDate, text) {
    if (!isoDate) return;
    const clean = String(text || '').trim();
    if (clean) {
      this.notes[isoDate] = clean;
    } else {
      delete this.notes[isoDate];
    }
    localStorage.setItem(KEYS.NOTES, JSON.stringify(this.notes));
    this.notify('notes');
  }

  // --- RECURRING FAMILY TITHIS ---
  addFamilyEvent({ title, type = 'birthday', monthHi, tithi, note = '' }) {
    const cleanTitle = String(title || '').trim();
    const cleanMonth = stripAdhikPrefix(monthHi);
    const cleanTithi = String(tithi || '').trim();
    if (!cleanTitle || !cleanMonth || !cleanTithi) return null;

    const item = {
      id: `fam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      type: FAMILY_EVENT_TYPES[type] ? type : 'other',
      monthHi: cleanMonth,
      tithi: cleanTithi,
      note: String(note || '').trim()
    };

    this.familyEvents.push(item);
    localStorage.setItem(KEYS.FAMILY, JSON.stringify(this.familyEvents));
    this.notify('family');
    return item;
  }

  deleteFamilyEvent(id) {
    this.familyEvents = this.familyEvents.filter((ev) => ev.id !== id);
    localStorage.setItem(KEYS.FAMILY, JSON.stringify(this.familyEvents));
    this.notify('family');
  }

  getFamilyEventsForRow(row) {
    if (!row || this.familyEvents.length === 0) return [];
    const rowMonthBase = stripAdhikPrefix(row.monthHi);
    const rowTithis = String(row.tithi || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    return this.familyEvents.filter(
      (ev) => ev.monthHi === rowMonthBase && rowTithis.includes(String(ev.tithi))
    );
  }

  // --- VRAT LOG ---
  isVratDone(isoDate) {
    return this.vratLog.has(isoDate);
  }

  toggleVrat(isoDate) {
    if (!isoDate) return false;
    let done = false;
    if (this.vratLog.has(isoDate)) {
      this.vratLog.delete(isoDate);
    } else {
      this.vratLog.add(isoDate);
      done = true;
    }
    localStorage.setItem(KEYS.VRAT, JSON.stringify([...this.vratLog]));
    this.notify('vrat');
    return done;
  }

  // --- JAP MALA COUNTER + WEB AUDIO TEMPLE BELL ---
  setMantra(mantra) {
    this.mala.mantra = String(mantra || 'ॐ नमः शिवाय').trim();
    this._saveMala();
    this.notify('mala');
  }

  setMalaTarget(target) {
    const valid = [11, 21, 51, 108, 1008].includes(Number(target)) ? Number(target) : 108;
    this.mala.targetBeads = valid;
    if (this.mala.beads >= valid) this.mala.beads = 0;
    this._saveMala();
    this.notify('mala');
  }

  toggleMalaSound() {
    this.mala.soundEnabled = !this.mala.soundEnabled;
    this._saveMala();
    this.notify('mala');
    return this.mala.soundEnabled;
  }

  incrementBead() {
    const today = getLocalTodayISO();
    if (this.mala.lastDate !== today) {
      this.mala.malasToday = 0;
      this.mala.lastDate = today;
    }

    const goal = Number(this.mala.targetBeads) || 108;
    this.mala.beads += 1;
    let completedMala = false;

    if (this.mala.beads >= goal) {
      this.mala.beads = 0;
      this.mala.malasToday += 1;
      this.mala.totalMalas += 1;
      this.mala.history[today] = (this.mala.history[today] || 0) + 1;
      if (this.mala.malasToday === 1) {
        this.mala.streak = (this.mala.streak || 0) + 1;
      }
      completedMala = true;

      if (this.mala.soundEnabled) {
        playTempleBell();
      }
      if (navigator.vibrate) {
        navigator.vibrate([80, 60, 120]);
      }
    } else {
      if (this.mala.soundEnabled) {
        playBeadClick();
      }
      if (navigator.vibrate) {
        navigator.vibrate(12);
      }
    }

    this._saveMala();
    this.notify('mala');
    return { ...this.mala, completedMala };
  }

  resetCurrentBeads() {
    this.mala.beads = 0;
    this._saveMala();
    this.notify('mala');
  }

  // --- JSON BACKUP EXPORT & IMPORT ---
  exportBundle() {
    return {
      app: 'Bharatiya Panchang Pro',
      exportedAt: new Date().toISOString(),
      notes: this.notes,
      familyEvents: this.familyEvents,
      vratLog: [...this.vratLog],
      mala: this.mala,
      janmaProfile: this.janmaProfile,
      bookmarks: JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.BOOKMARKS) || '[]')
    };
  }

  importBundle(jsonText) {
    const data = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    if (!data || typeof data !== 'object') throw new Error('अमान्य बैकअप फाइल');

    if (data.notes && typeof data.notes === 'object') {
      this.notes = data.notes;
      localStorage.setItem(KEYS.NOTES, JSON.stringify(this.notes));
    }
    if (Array.isArray(data.familyEvents)) {
      this.familyEvents = data.familyEvents;
      localStorage.setItem(KEYS.FAMILY, JSON.stringify(this.familyEvents));
    }
    if (Array.isArray(data.vratLog)) {
      this.vratLog = new Set(data.vratLog);
      localStorage.setItem(KEYS.VRAT, JSON.stringify([...this.vratLog]));
    }
    if (data.mala && typeof data.mala === 'object') {
      this.mala = {
        ...this.mala,
        ...data.mala,
        history: data.mala.history && typeof data.mala.history === 'object' ? data.mala.history : {}
      };
      this._saveMala();
    }
    if (data.janmaProfile && typeof data.janmaProfile === 'object') {
      this.janmaProfile = { ...this.janmaProfile, ...data.janmaProfile };
      localStorage.setItem(KEYS.JANMA, JSON.stringify(this.janmaProfile));
    }
    if (Array.isArray(data.bookmarks)) {
      localStorage.setItem(CONFIG.STORAGE_KEYS.BOOKMARKS, JSON.stringify(data.bookmarks));
    }

    this.notify('import');
    return true;
  }
}

export const personal = new PersonalStore();