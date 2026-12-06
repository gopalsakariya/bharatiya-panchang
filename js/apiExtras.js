import { parseLocalISO } from './utils.js';

const CACHE_PREFIX = 'bp_ext_cache_v1_';

function readCached(key, ttlMs) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.ts > ttlMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCached(key, data) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore quota errors
  }
}

/**
 * 1. Open-Meteo Global Geocoding API (Free, Keyless, CORS-ready)
 * Searches villages, towns, and cities worldwide
 */
export async function searchGlobalLocations(query, count = 8) {
  const clean = String(query || '').trim();
  if (clean.length < 2) return [];

  const cacheKey = `geo_${clean.toLowerCase()}_${count}`;
  const cached = readCached(cacheKey, 7 * 86400000);
  if (cached) return cached;

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=${count}&language=hi&format=json`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    const results = Array.isArray(json.results)
      ? json.results.map((item) => ({
          id: `om_${item.id}`,
          name: item.admin1 ? `${item.name}, ${item.admin1}` : item.name,
          nameEn: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
          lat: Number(item.latitude),
          lng: Number(item.longitude),
          elevation: item.elevation ?? 0,
          timezone: item.timezone || 'Asia/Kolkata'
        }))
      : [];

    if (results.length > 0) writeCached(cacheKey, results);
    return results;
  } catch {
    return [];
  }
}

/**
 * 2. Open-Meteo Weather & Moonrise Cloud Cover API (Free, Keyless)
 * Provides current temperature and Chandra Darshan / Sankashti sky clarity
 */
export async function getSkyAndWeather(lat, lng) {
  const rLat = Number(lat).toFixed(2);
  const rLng = Number(lng).toFixed(2);
  const cacheKey = `wx_${rLat}_${rLng}`;
  const cached = readCached(cacheKey, 60 * 60 * 1000); // 1 hour cache
  if (cached) return cached;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${rLat}&longitude=${rLng}&current=temperature_2m,cloud_cover,weather_code&hourly=cloud_cover&forecast_days=2&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const current = json.current || {};
    const cloudPct = typeof current.cloud_cover === 'number' ? current.cloud_cover : null;

    // Evening moonrise window (~19:00–21:00 local index 19..21)
    const hourlyClouds = Array.isArray(json.hourly?.cloud_cover) ? json.hourly.cloud_cover : [];
    const eveningCloud =
      hourlyClouds.length >= 21
        ? Math.round((hourlyClouds[19] + hourlyClouds[20] + hourlyClouds[21]) / 3)
        : cloudPct;

    let darshanLabel = 'स्पष्ट आकाश (चंद्र दर्शन उत्तम)';
    if (eveningCloud !== null) {
      if (eveningCloud <= 25) darshanLabel = 'निर्मल आकाश — चंद्र दर्शन उत्तम ✨';
      else if (eveningCloud <= 60) darshanLabel = 'आंशिक बादल — चंद्र दर्शन संभव ⛅';
      else darshanLabel = 'घने बादल — चंद्र दर्शन कठिन ☁️';
    }

    const result = {
      tempC: typeof current.temperature_2m === 'number' ? Math.round(current.temperature_2m) : null,
      cloudPct,
      eveningCloud,
      darshanLabel
    };
    writeCached(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

/**
 * 3. Bhagavad Gita 700-Shloka API (vedicscriptures.github.io) + Offline Fallback
 */
let offlineGitaCache = null;

export async function loadOfflineGitaBundle() {
  if (offlineGitaCache) return offlineGitaCache;
  try {
    const res = await fetch('./data/gita.json');
    if (res.ok) {
      offlineGitaCache = await res.json();
      return offlineGitaCache;
    }
  } catch {
    // ignore
  }
  return {
    chapterCounts: [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78],
    chapterNamesHi: [],
    offlineVerses: []
  };
}

export async function fetchGitaVerse(chapter, verse) {
  const ch = Number(chapter) || 2;
  const sl = Number(verse) || 47;
  const cacheKey = `gita_${ch}_${sl}`;
  const cached = readCached(cacheKey, 30 * 86400000);
  if (cached) return cached;

  try {
    const res = await fetch(`https://vedicscriptures.github.io/slok/${ch}/${sl}`);
    if (res.ok) {
      const data = await res.json();
      const formatted = {
        chapter: data.chapter || ch,
        verse: data.verse || sl,
        slok: data.slok || '',
        transliteration: data.transliteration || '',
        hindi: data.tej?.ht || data.rams?.ht || data.chinmay?.hc || ''
      };
      if (formatted.slok) {
        writeCached(cacheKey, formatted);
        return formatted;
      }
    }
  } catch {
    // fallback to offline bundle
  }

  const bundle = await loadOfflineGitaBundle();
  const exact = bundle.offlineVerses?.find((v) => v.chapter === ch && v.verse === sl);
  if (exact) return exact;
  return bundle.offlineVerses?.[0] || null;
}

export async function getDailyGitaShloka(isoDate) {
  const bundle = await loadOfflineGitaBundle();
  const dt = parseLocalISO(isoDate) || new Date();
  const daySeed = dt.getFullYear() * 372 + (dt.getMonth() + 1) * 31 + dt.getDate();

  // Pick deterministically across all 18 chapters
  const counts = bundle.chapterCounts || [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78];
  const chIdx = daySeed % 18;
  const maxVerse = counts[chIdx] || 20;
  const verseNum = (daySeed % maxVerse) + 1;

  const live = await fetchGitaVerse(chIdx + 1, verseNum);
  if (live) {
    return {
      ...live,
      chapterNameHi: bundle.chapterNamesHi?.[live.chapter - 1] || ''
    };
  }

  const fallbackList = bundle.offlineVerses || [];
  const chosen = fallbackList[daySeed % Math.max(1, fallbackList.length)] || null;
  return chosen
    ? { ...chosen, chapterNameHi: bundle.chapterNamesHi?.[chosen.chapter - 1] || '' }
    : null;
}

/**
 * 4. Wikimedia REST API ("On This Day" Historical Events)
 */
export async function getOnThisDayEvents(isoDate, limit = 4) {
  const dt = parseLocalISO(isoDate);
  if (!dt) return [];
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');

  const cacheKey = `otd_${mm}_${dd}`;
  const cached = readCached(cacheKey, 14 * 86400000);
  if (cached) return cached.slice(0, limit);

  try {
    const url = `https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/${mm}/${dd}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    const events = Array.isArray(json.events)
      ? json.events.slice(0, 8).map((ev) => ({
          year: ev.year,
          text: ev.text
        }))
      : [];
    if (events.length > 0) writeCached(cacheKey, events);
    return events.slice(0, limit);
  } catch {
    return [];
  }
}