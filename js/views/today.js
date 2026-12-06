import { store } from '../store.js';
import { personal, FAMILY_EVENT_TYPES } from '../personal.js';
import { getDayAstronomy, getSamvatsaraInfo, formatTimeIST, formatRange } from '../astronomy.js';
import { getPersonalDailyScore } from '../jyotish.js';
import { getSkyAndWeather, getDailyGitaShloka } from '../apiExtras.js';
import { openPosterEditor } from '../shareCard.js';
import { getMatchingKathasForRow, openKathaReader } from '../kathas.js';
import { speakDayPanchang, speakCustomText, isSpeaking } from '../voice.js';
import {
  escapeHtml,
  formatDigits,
  formatGregorianFullHi,
  formatGregorianShort,
  daysBetweenISO,
  parseLocalISO,
  buildGoogleCalUrl,
  downloadICS,
  shareDayDetails,
  showToast,
  refreshIcons
} from '../utils.js';

let muhuratTab = 'chog-day'; // 'chog-day' | 'chog-night' | 'hora-day' | 'hora-night' | 'gowri-day' | 'gowri-night'

function getCountdownBadge(baseISO, targetISO, useDev) {
  const diff = daysBetweenISO(baseISO, targetISO);
  if (diff === null) return '';
  if (diff < 0) return '<span class="badge badge-past">बीत चुका ✓</span>';
  if (diff === 0) return '<span class="badge badge-accent">आज ही</span>';
  if (diff === 1) return '<span class="badge badge-festival">कल</span>';
  return `<span class="badge">${formatDigits(diff, useDev)} दिन शेष</span>`;
}

function getRelativeToTodayLabel(isoDate, useDev) {
  const diff = daysBetweenISO(store.todayISO, isoDate);
  if (diff === null) return '';
  if (diff === 0) return 'आज का पंचांग';
  if (diff === 1) return 'कल का पंचांग';
  if (diff === -1) return 'बीता कल';
  if (diff > 1) return `आज से ${formatDigits(diff, useDev)} दिन बाद`;
  return `आज से ${formatDigits(Math.abs(diff), useDev)} दिन पहले`;
}

function getQualityBadge(quality) {
  if (quality === 'best') return '<span class="badge badge-good">सर्वोत्तम</span>';
  if (quality === 'good') return '<span class="badge badge-good">शुभ</span>';
  if (quality === 'neutral') return '<span class="badge">सामान्य</span>';
  return '<span class="badge badge-bad">अशुभ</span>';
}

function getCombinedHighlightsForRow(row) {
  if (!row) return [];
  const items = [];
  if (row.hasFestival) {
    row.noteItems.forEach((n) => items.push({ kind: 'festival', text: n }));
  }
  const fam = personal.getFamilyEventsForRow(row);
  fam.forEach((ev) => {
    const meta = FAMILY_EVENT_TYPES[ev.type] || FAMILY_EVENT_TYPES.other;
    items.push({ kind: 'family', text: `${ev.title} (${meta.label})` });
  });
  const pNote = personal.getNote(row.isoDate);
  if (pNote) {
    items.push({ kind: 'note', text: `नोट: ${pNote}` });
  }
  return items;
}

function getBannerHighlightCards(baseISO) {
  const cards = [];
  const todayRow = store.byDate.get(baseISO);
  const todayItems = getCombinedHighlightsForRow(todayRow);

  if (todayRow && todayItems.length > 0) {
    cards.push({
      kicker: todayRow.isoDate === store.todayISO ? 'आज के पर्व एवं विशेष नोट' : 'इस दिन के पर्व एवं नोट',
      row: todayRow,
      items: todayItems,
      diffDays: 0
    });
  }

  const nextRow = store.rows.find((r) => {
    if (!r.isoDate || r.isoDate <= baseISO) return false;
    return getCombinedHighlightsForRow(r).length > 0;
  });

  if (nextRow) {
    cards.push({
      kicker: 'अगला पर्व / विशेष विवरण',
      row: nextRow,
      items: getCombinedHighlightsForRow(nextRow),
      diffDays: daysBetweenISO(baseISO, nextRow.isoDate)
    });
  }

  return cards;
}

/**
 * Reusable Panchang Hero Banner — shared by both Today page and Month Calendar page
 */
export function buildHeroBannerHtml(row, { mode = 'today', useDev = false } = {}) {
  const astro = getDayAstronomy(row.isoDate, store.location.lat, store.location.lng);
  const samvatsara = getSamvatsaraInfo(row.vikramYear);
  const isExactToday = row.isoDate === store.todayISO;
  const pillIcon = isExactToday ? 'sun' : 'calendar-days';
  const pillText = isExactToday
    ? 'आज का पंचांग'
    : mode === 'calendar'
    ? 'उपलब्ध प्रथम तिथि'
    : getRelativeToTodayLabel(row.isoDate, useDev);

  const jp = personal.janmaProfile;
  const pScore = jp.enabled
    ? getPersonalDailyScore(jp.nakshatraIndex, jp.rashiIndex, astro.nakshatra.index - 1, astro.chandraRashi.index - 1)
    : null;

  const highlightCards = getBannerHighlightCards(row.isoDate);
  const highlightStripHtml = highlightCards.length
    ? `
      <div class="hero-highlight-strip">
        ${highlightCards
          .map((card) => {
            const countdownLabel =
              card.diffDays === 0
                ? 'आज ही'
                : card.diffDays === 1
                ? 'कल • १ दिन शेष'
                : `${formatDigits(card.diffDays, useDev)} दिन शेष`;

            const listHtml = card.items
              .map(
                (it) =>
                  `<li><span>•</span><span>${escapeHtml(it.text)}</span></li>`
              )
              .join('');

            return `
              <button type="button" class="hero-highlight-card" data-highlight-row-id="${card.row.id}" title="पूर्ण विवरण देखें">
                <div class="hero-highlight-head">
                  <span class="hero-highlight-kicker"><i data-lucide="sparkles"></i> ${escapeHtml(card.kicker)}</span>
                  <span class="hero-countdown-pill">${escapeHtml(countdownLabel)}</span>
                </div>
                <ul class="hero-highlight-list">${listHtml}</ul>
                <div class="hero-highlight-sub">
                  ${escapeHtml(card.row.monthHi)} • तिथि ${escapeHtml(formatDigits(card.row.tithi, useDev))} • ${escapeHtml(formatGregorianFullHi(card.row.isoDate, card.row.weekday, useDev))}
                </div>
              </button>
            `;
          })
          .join('')}
      </div>
    `
    : '';

  const middleBtn =
    mode === 'calendar'
      ? `<button type="button" class="btn" data-hero-action="open-full">
           <i data-lucide="maximize-2"></i> आज का पूर्ण पृष्ठ
         </button>`
      : `<button type="button" class="btn" data-hero-action="open-calendar">
           <i data-lucide="calendar-days"></i> माह का कैलेंडर
         </button>`;

  const speaking = isSpeaking();

  return `
    <section class="hero-card">
      <div class="hero-top">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <span class="hero-pill"><i data-lucide="${pillIcon}"></i> ${escapeHtml(pillText)}</span>
          <span class="hero-pill"><i data-lucide="map-pin"></i> ${escapeHtml(store.location.name)}</span>
          ${samvatsara.nameHi ? `<span class="hero-pill">🕉️ ${escapeHtml(samvatsara.nameHi)} संवत्सर</span>` : ''}
          ${pScore ? `<span class="hero-pill" style="background:rgba(52,211,153,0.24);">✨ ${escapeHtml(pScore.taraName)}</span>` : ''}
          ${astro.sankrantiName ? `<span class="hero-pill" style="background:rgba(255,213,79,0.28); color:#fff8e1;">☀ ${escapeHtml(astro.sankrantiName)}</span>` : ''}
          ${astro.isPanchak ? `<span class="hero-pill" style="background:rgba(248,113,113,0.32);">⚠ ${escapeHtml(astro.panchakName)}</span>` : ''}
        </div>
        <span class="hero-pill" title="नया हिन्दू दिन प्रातः ४:१५ बजे से प्रारंभ होता है"><i data-lucide="sunrise"></i> नया दिन ४:१५ AM</span>
      </div>

      <!-- Uniform 2-Row Tithi + Vikram Samvat & Kali Yuga Year -->
      <h2 class="hero-tithi">${escapeHtml(row.monthHi)} • तिथि ${escapeHtml(formatDigits(row.tithi, useDev))}</h2>
      <div class="hero-samvat-row">विक्रम संवत ${escapeHtml(formatDigits(row.vikramYear, useDev))} • कलियुग वर्ष ${escapeHtml(formatDigits(row.kaliYuga, useDev))}</div>
      <p class="hero-date">${escapeHtml(formatGregorianFullHi(row.isoDate, row.weekday, useDev))}</p>

      <div class="hero-meta-grid">
        <div class="hero-meta-box">
          <div class="hero-meta-label">नक्षत्र एवं नित्य योग</div>
          <div class="hero-meta-value">${escapeHtml(astro.nakshatra.nameHi)} (पद ${escapeHtml(formatDigits(astro.nakshatra.pada, useDev))}) • ${escapeHtml(astro.yoga.nameHi)}</div>
        </div>
        <div class="hero-meta-box">
          <div class="hero-meta-label">ऋतु • चंद्रमा (${escapeHtml(astro.chandraRashi.nameHi)})</div>
          <div class="hero-meta-value">${escapeHtml(row.ritu || '—')} • ${astro.moon.emoji} ${escapeHtml(formatDigits(astro.moon.illumination, useDev))}%</div>
        </div>
        <div class="hero-meta-box">
          <div class="hero-meta-label">सूर्योदय / सूर्यास्त</div>
          <div class="hero-meta-value">${escapeHtml(formatTimeIST(astro.sunrise, useDev))} / ${escapeHtml(formatTimeIST(astro.sunset, useDev))}</div>
        </div>
      </div>

      ${highlightStripHtml}

      <div class="hero-actions no-print">
        <button type="button" class="btn" data-hero-action="details">
          <i data-lucide="info"></i> पूर्ण विवरण
        </button>
        ${middleBtn}
        <button type="button" class="btn ${speaking ? 'is-speaking' : ''}" data-hero-action="listen">
          <i data-lucide="${speaking ? 'square' : 'volume-2'}"></i> ${speaking ? 'रोकें' : 'सुनें'}
        </button>
        <button type="button" class="btn" data-hero-action="card">
          <i data-lucide="image"></i> WhatsApp पोस्टर
        </button>
        <button type="button" class="btn" data-hero-action="share">
          <i data-lucide="share-2"></i> शेयर
        </button>
      </div>
    </section>
  `;
}

export function bindHeroBannerEvents(container, row, { openDayModal, openFestivalModal, navigate }) {
  const astro = getDayAstronomy(row.isoDate, store.location.lat, store.location.lng);
  const familyMatches = personal.getFamilyEventsForRow(row);

  container.querySelectorAll('[data-highlight-row-id]').forEach((card) => {
    card.addEventListener('click', () => {
      const targetRow = store.rows[Number(card.dataset.highlightRowId)];
      if (!targetRow) return;
      if (targetRow.hasFestival && openFestivalModal) {
        openFestivalModal(targetRow);
      } else {
        openDayModal(targetRow);
      }
    });
  });

  container.querySelector('[data-hero-action="details"]')?.addEventListener('click', () => {
    openDayModal(row);
  });

  container.querySelector('[data-hero-action="open-calendar"]')?.addEventListener('click', () => {
    store.setSelectedMonth(row.monthIndex);
    navigate('calendar');
  });

  container.querySelector('[data-hero-action="open-full"]')?.addEventListener('click', () => {
    navigate('today');
  });

  const listenBtn = container.querySelector('[data-hero-action="listen"]');
  listenBtn?.addEventListener('click', () => {
    const started = speakDayPanchang(row, {
      astro,
      location: store.location,
      lang: store.lang,
      familyEvents: familyMatches,
      onEnd: () => {
        listenBtn.classList.remove('is-speaking');
        listenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
        refreshIcons(listenBtn);
      }
    });
    if (started) {
      listenBtn.classList.add('is-speaking');
      listenBtn.innerHTML = '<i data-lucide="square"></i> रोकें';
      refreshIcons(listenBtn);
    } else {
      listenBtn.classList.remove('is-speaking');
      listenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
      refreshIcons(listenBtn);
    }
  });

  container.querySelector('[data-hero-action="card"]')?.addEventListener('click', () => {
    openPosterEditor(row, {
      theme: store.theme,
      location: store.location,
      useDev: store.useDevanagariDigits,
      familyEvents: familyMatches
    });
  });

  container.querySelector('[data-hero-action="share"]')?.addEventListener('click', () => {
    shareDayDetails(row);
  });
}

function buildMuhuratSlotsHtml(slots, activeSlot, useDev) {
  return slots
    .map((slot) => {
      const isNow = activeSlot && activeSlot.start.getTime() === slot.start.getTime();
      return `
        <div class="choghadiya-slot quality-${slot.quality} ${isNow ? 'is-now' : ''}">
          <div class="choghadiya-name">
            <span>${escapeHtml(slot.hi)} ${isNow ? '• अभी' : ''}</span>
            ${getQualityBadge(slot.quality)}
          </div>
          <div class="choghadiya-time">${escapeHtml(formatRange(slot.start, slot.end, useDev))}</div>
          <div style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(slot.desc)}</div>
        </div>
      `;
    })
    .join('');
}

export function renderToday(container, { openDayModal, openFestivalModal, navigate, targetDate = '' }) {
  const d = store.useDevanagariDigits;
  const requestedRow = targetDate ? store.byDate.get(targetDate) : null;
  const activeRow = requestedRow || store.getTodayRow();
  const isCustomDay = Boolean(requestedRow && requestedRow.isoDate !== store.todayISO);

  if (!activeRow) {
    container.innerHTML = `
      <div class="empty-state">
        <i data-lucide="calendar-x"></i>
        <p>पंचांग डेटा उपलब्ध नहीं है।</p>
      </div>
    `;
    return;
  }

  const astro = getDayAstronomy(activeRow.isoDate, store.location.lat, store.location.lng);
  const activeMonth = store.getMonth(activeRow.monthIndex);

  const monthFestivals = activeMonth ? activeMonth.rows.filter((r) => r.hasFestival) : [];
  const nextFestInMonth =
    monthFestivals.find((f) => f.isoDate && f.isoDate >= activeRow.isoDate) || null;
  const nextFestDays = nextFestInMonth
    ? daysBetweenISO(activeRow.isoDate, nextFestInMonth.isoDate)
    : null;

  const prevRow = activeRow.id > 0 ? store.rows[activeRow.id - 1] : null;
  const nextRow = activeRow.id < store.rows.length - 1 ? store.rows[activeRow.id + 1] : null;
  const bookmarked = store.isBookmarked(activeRow.isoDate);
  const vratDone = personal.isVratDone(activeRow.isoDate);
  const familyMatches = personal.getFamilyEventsForRow(activeRow);
  const existingNote = personal.getNote(activeRow.isoDate);

  const isEkadashi =
    String(activeRow.tithi || '').split(',').map((t) => t.trim()).includes('11') ||
    /एकादशी|ekadashi/i.test(activeRow.combinedNotes || '');
  const paranaWindow = isEkadashi
    ? formatRange(astro.tomorrowSunrise, new Date(astro.tomorrowSunrise.getTime() + 2.5 * 3600000), d)
    : '';

  const bookmarkedRows = [...store.bookmarks]
    .map((iso) => store.byDate.get(iso))
    .filter(Boolean)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));

  const contextBarHtml = isCustomDay
    ? `
      <div class="day-context-bar no-print">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="backToMonthBtn">
            <i data-lucide="arrow-left"></i> कैलेंडर पर लौटें
          </button>
          <button type="button" class="btn btn-sm btn-soft" id="resetToTodayBtn">
            <i data-lucide="sun"></i> आज का पंचांग
          </button>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="btn btn-sm" id="prevDayBtn" ${!prevRow ? 'disabled' : ''}>
            <i data-lucide="chevron-left"></i> पिछला दिन
          </button>
          <button type="button" class="btn btn-sm" id="nextDayBtn" ${!nextRow ? 'disabled' : ''}>
            अगला दिन <i data-lucide="chevron-right"></i>
          </button>
        </div>
      </div>
    `
    : '';

  const liveChoghadiyaHtml = astro.activeChoghadiya
    ? `
      <div class="live-choghadiya-banner quality-${astro.activeChoghadiya.quality}">
        <div>
          <div style="font-size:0.76rem; font-weight:700; color:var(--text-secondary); text-transform:uppercase;">
            अभी चल रहा चौघड़िया (${astro.activeChoghadiya.period === 'day' ? 'दिन' : 'रात्रि'}) ${astro.activeHora ? `• होरा: ${escapeHtml(astro.activeHora.hi)}` : ''} ${astro.activeGowri ? `• ${escapeHtml(astro.activeGowri.hi)}` : ''}
          </div>
          <div style="font-size:1.18rem; font-weight:800; margin-top:2px;">
            ${escapeHtml(astro.activeChoghadiya.hi)} चौघड़िया • ${escapeHtml(formatRange(astro.activeChoghadiya.start, astro.activeChoghadiya.end, d))}
          </div>
          <div style="font-size:0.82rem; color:var(--text-secondary);">
            ${escapeHtml(astro.activeChoghadiya.desc)}
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          ${getQualityBadge(astro.activeChoghadiya.quality)}
          <span class="badge badge-accent">शेष ${escapeHtml(formatDigits(astro.remainingMinutes, d))} मि</span>
        </div>
      </div>
    `
    : '';

  const familyBlockHtml = familyMatches.length
    ? `
      <div class="dialog-family-box">
        <div style="font-weight:700; margin-bottom:6px; color:var(--secondary);">परिवार तिथि (वार्षिक)</div>
        ${familyMatches
          .map((ev) => {
            const meta = FAMILY_EVENT_TYPES[ev.type] || FAMILY_EVENT_TYPES.other;
            return `<div style="font-size:0.92rem; font-weight:600;">• ${escapeHtml(ev.title)} <span style="color:var(--text-secondary); font-weight:500;">(${escapeHtml(meta.label)})</span>${ev.note ? ` — ${escapeHtml(ev.note)}` : ''}</div>`;
          })
          .join('')}
      </div>
    `
    : '';

  const festBlockHtml = activeRow.hasFestival
    ? `
      <div class="dialog-notes-box">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
          <span style="font-weight:700; color:var(--festival);">इस दिन के पर्व एवं विशेष</span>
          <div style="display:flex; gap:6px; align-items:center;">
            <span id="todayKathaBtnSlot"></span>
            <button type="button" class="btn btn-sm btn-soft no-print" id="todayFestYearsBtn" style="padding:3px 10px; font-size:0.75rem;">
              ${escapeHtml(activeRow.monthHi)} माह के पर्व →
            </button>
          </div>
        </div>
        <ul>${activeRow.noteItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </div>
    `
    : `<div id="todayKathaBtnSlot"></div>`;

  const dayDetailsCardHtml = `
    <section class="card stack-sm">
      <div class="section-header" style="margin-bottom:2px;">
        <h2 class="section-title"><i data-lucide="star"></i> दिन का विशेष विवरण, व्रत व निजी नोट</h2>
        <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
          <button type="button" class="btn btn-sm ${vratDone ? 'btn-primary' : ''}" id="dayVratBtn">
            <i data-lucide="${vratDone ? 'check-circle-2' : 'circle'}"></i> ${vratDone ? 'व्रत पूर्ण ✓' : 'व्रत मार्क करें'}
          </button>
          <button type="button" class="btn btn-sm ${bookmarked ? 'btn-soft' : ''}" id="dayBookmarkBtn">
            <i data-lucide="${bookmarked ? 'bookmark-check' : 'bookmark'}"></i> ${bookmarked ? 'सेव्ड' : 'बुकमार्क'}
          </button>
          <a href="${buildGoogleCalUrl(activeRow)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">
            <i data-lucide="calendar-plus"></i> Google Cal
          </a>
          <button type="button" class="btn btn-sm" id="dayIcsBtn">
            <i data-lucide="download"></i> .ICS
          </button>
        </div>
      </div>

      ${
        paranaWindow
          ? `<div class="detail-kv" style="border-left:4px solid var(--success);">
               <div class="detail-kv-label">एकादशी पारण समय (अगले दिन द्वादशी व्रत खोलने का मुहूर्त)</div>
               <div class="detail-kv-val" style="color:var(--success);">अगले प्रातः ${escapeHtml(paranaWindow)}</div>
             </div>`
          : ''
      }

      ${festBlockHtml}
      ${familyBlockHtml}

      <div class="detail-kv stack-sm no-print" style="gap:8px;">
        <label class="detail-kv-label" for="todayPersonalNoteInput">इस तिथि का निजी नोट</label>
        <textarea id="todayPersonalNoteInput" class="textarea-input" placeholder="इस दिन के लिए अपना रिमाइंडर या नोट लिखें...">${escapeHtml(existingNote)}</textarea>
        <div style="display:flex; justify-content:flex-end;">
          <button type="button" class="btn btn-sm btn-soft" id="todaySaveNoteBtn">
            <i data-lucide="save"></i> नोट सेव करें
          </button>
        </div>
      </div>
    </section>
  `;

  const monthFestListHtml = monthFestivals.length
    ? monthFestivals
        .map((f) => {
          const dt = parseLocalISO(f.isoDate);
          const dayNum = dt ? formatDigits(dt.getDate(), d) : '';
          const monShort = dt ? dt.toLocaleString('en-IN', { month: 'short' }) : '';
          return `
            <button type="button" class="festival-item ${f.isPast ? 'is-past' : ''}" data-fest-iso="${escapeHtml(f.isoDate)}">
              <div class="festival-date-box">
                <div class="festival-date-day">${escapeHtml(dayNum)}</div>
                <div class="festival-date-mon">${escapeHtml(monShort)}</div>
              </div>
              <div class="festival-info">
                <div class="festival-title">${escapeHtml(f.combinedNotes)}</div>
                <div class="festival-meta">${escapeHtml(f.monthHi)} • तिथि ${escapeHtml(formatDigits(f.tithi, d))} • संवत ${escapeHtml(formatDigits(f.vikramYear, d))}</div>
              </div>
              <div>${getCountdownBadge(store.todayISO, f.isoDate, d)}</div>
            </button>
          `;
        })
        .join('')
    : `<div class="empty-state"><p>इस माह में कोई विशेष पर्व दर्ज नहीं है।</p></div>`;

  const bookmarksSection = bookmarkedRows.length
    ? `
      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="bookmark"></i> बुकमार्क की गई तिथियाँ</h2>
          <span class="badge">${formatDigits(bookmarkedRows.length, d)}</span>
        </div>
        <div class="festival-list">
          ${bookmarkedRows
            .map(
              (r) => `
              <button type="button" class="festival-item ${r.isPast ? 'is-past' : ''}" style="border-left-color:var(--warning);" data-day-iso="${escapeHtml(r.isoDate)}">
                <div class="festival-info">
                  <div class="festival-title">${escapeHtml(r.combinedNotes || `${r.monthHi} — तिथि ${formatDigits(r.tithi, d)}`)}</div>
                  <div class="festival-meta">${escapeHtml(formatGregorianFullHi(r.isoDate, r.weekday, d))}</div>
                </div>
                <div style="display:flex; gap:6px; align-items:center;">
                  ${r.isPast ? '<span class="badge badge-past">बीत चुका ✓</span>' : ''}
                  <span class="badge">${escapeHtml(formatGregorianShort(r.isoDate, d))}</span>
                </div>
              </button>
            `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  const getSlotsForTab = (tabId) => {
    if (tabId === 'chog-night') return { slots: astro.nightChoghadiya, active: astro.activeChoghadiya };
    if (tabId === 'hora-day') return { slots: astro.dayHora, active: astro.activeHora };
    if (tabId === 'hora-night') return { slots: astro.nightHora, active: astro.activeHora };
    if (tabId === 'gowri-day') return { slots: astro.dayGowri, active: astro.activeGowri };
    if (tabId === 'gowri-night') return { slots: astro.nightGowri, active: astro.activeGowri };
    return { slots: astro.dayChoghadiya, active: astro.activeChoghadiya };
  };

  const currentSlotSet = getSlotsForTab(muhuratTab);

  container.innerHTML = `
    <div class="stack-md">
      ${contextBarHtml}

      <!-- Hero Panchang Card -->
      ${buildHeroBannerHtml(activeRow, { mode: 'today', useDev: d })}

      <!-- Panch-Anga (Tithi, Vara, Nakshatra, Yoga, Karana) + Rashi & Alerts -->
      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="compass"></i> पञ्चाङ्ग तत्व (नक्षत्र, योग, करण व राशि)</h2>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${astro.sankrantiName ? `<span class="badge badge-accent">☀ ${escapeHtml(astro.sankrantiName)}</span>` : ''}
            ${astro.isPanchak ? `<span class="badge badge-bad">⚠ ${escapeHtml(astro.panchakName)}</span>` : ''}
            ${astro.isBhadra ? '<span class="badge badge-bad">⚠ भद्रा (विष्टि करण)</span>' : ''}
          </div>
        </div>

        <div class="grid-4">
          <div class="detail-kv">
            <div class="detail-kv-label">नक्षत्र एवं चरण</div>
            <div class="detail-kv-val">${escapeHtml(astro.nakshatra.nameHi)} • पद ${escapeHtml(formatDigits(astro.nakshatra.pada, d))}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">देवता: ${escapeHtml(astro.nakshatra.deity)} • स्वामी: ${escapeHtml(astro.nakshatra.lord)}</div>
          </div>

          <div class="detail-kv">
            <div class="detail-kv-label">नित्य योग एवं करण</div>
            <div class="detail-kv-val">${escapeHtml(astro.yoga.nameHi)} • ${escapeHtml(astro.karana.nameHi)}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">योग फल: ${astro.yoga.isAuspicious ? 'शुभ योग' : 'सामान्य/सावधानी'}</div>
          </div>

          <div class="detail-kv">
            <div class="detail-kv-label">चंद्र राशि एवं सूर्य राशि</div>
            <div class="detail-kv-val">${astro.chandraRashi.emoji} ${escapeHtml(astro.chandraRashi.nameHi)} • ${astro.suryaRashi.emoji} ${escapeHtml(astro.suryaRashi.nameHi)}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">चंद्र कला: ${escapeHtml(astro.moon.nameHi)} (${escapeHtml(formatDigits(astro.moon.illumination, d))}%)</div>
          </div>

          <div class="detail-kv">
            <div class="detail-kv-label">दिशा शूल एवं यात्रा उपाय</div>
            <div class="detail-kv-val" style="color:var(--warning);">${escapeHtml(astro.dishaShool.dir)}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">उपाय: ${escapeHtml(astro.dishaShool.parihara)}</div>
          </div>
        </div>
      </section>

      <!-- Live Muhurat, Brahma Muhurta, Astronomy, Choghadiya, Hora & Gowri Panchangam -->
      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="clock-3"></i> मुहूर्त, ब्रह्म मुहूर्त, चौघड़िया, होरा व गौरी पंचांग (${escapeHtml(store.location.name)})</h2>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <span id="todaySkyWeatherSlot"></span>
            <button type="button" class="btn btn-sm no-print" id="changeCityBtn">
              <i data-lucide="map-pin"></i> शहर बदलें
            </button>
          </div>
        </div>

        ${liveChoghadiyaHtml}

        <div class="grid-4" style="margin-bottom:16px;">
          <div class="detail-kv">
            <div class="detail-kv-label">ब्रह्म मुहूर्त एवं प्रातः संध्या</div>
            <div class="detail-kv-val" style="color:var(--accent);">${escapeHtml(formatRange(astro.brahmaMuhurta.start, astro.brahmaMuhurta.end, d))}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">प्रातः संध्या: ${escapeHtml(formatRange(astro.pratahSandhya.start, astro.pratahSandhya.end, d))}</div>
          </div>

          <div class="detail-kv">
            <div class="detail-kv-label">सूर्योदय / सूर्यास्त</div>
            <div class="detail-kv-val">${escapeHtml(formatTimeIST(astro.sunrise, d))} • ${escapeHtml(formatTimeIST(astro.sunset, d))}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">सायं संध्या: ${escapeHtml(formatRange(astro.sayamSandhya.start, astro.sayamSandhya.end, d))}</div>
          </div>

          <div class="detail-kv">
            <div class="detail-kv-label">अभिजित मुहूर्त (शुभ)</div>
            <div class="detail-kv-val" style="color:var(--success);">
              ${astro.abhijit.isWednesday ? 'बुधवार (त्याज्य)' : escapeHtml(formatRange(astro.abhijit.start, astro.abhijit.end, d))}
            </div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">मध्याह्न: ${escapeHtml(formatTimeIST(astro.solarNoon, d))}</div>
          </div>

          <div class="detail-kv">
            <div class="detail-kv-label">राहुकाल / यमगण्ड / गुलिक</div>
            <div class="detail-kv-val" style="color:var(--danger);">${escapeHtml(formatRange(astro.rahuKaal.start, astro.rahuKaal.end, d))}</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">यम: ${escapeHtml(formatTimeIST(astro.yamaganda.start, d))} • गुलिक: ${escapeHtml(formatTimeIST(astro.gulikaKaal.start, d))}</div>
          </div>
        </div>

        <div class="section-header" style="margin-bottom:10px;">
          <span style="font-weight:700; font-size:0.94rem;">चौघड़िया, ग्रह होरा एवं गौरी पंचांग</span>
          <div class="chip-row no-print">
            <button type="button" class="chip ${muhuratTab === 'chog-day' ? 'active' : ''}" data-muhurat-tab="chog-day">दिन चौघड़िया</button>
            <button type="button" class="chip ${muhuratTab === 'chog-night' ? 'active' : ''}" data-muhurat-tab="chog-night">रात्रि चौघड़िया</button>
            <button type="button" class="chip ${muhuratTab === 'hora-day' ? 'active' : ''}" data-muhurat-tab="hora-day">दिन होरा (१२)</button>
            <button type="button" class="chip ${muhuratTab === 'hora-night' ? 'active' : ''}" data-muhurat-tab="hora-night">रात्रि होरा (१२)</button>
            <button type="button" class="chip ${muhuratTab === 'gowri-day' ? 'active' : ''}" data-muhurat-tab="gowri-day">दिन गौरी (८)</button>
            <button type="button" class="chip ${muhuratTab === 'gowri-night' ? 'active' : ''}" data-muhurat-tab="gowri-night">रात्रि गौरी (८)</button>
          </div>
        </div>

        <div class="choghadiya-grid" id="choghadiyaGrid">
          ${buildMuhuratSlotsHtml(currentSlotSet.slots, currentSlotSet.active, d)}
        </div>
      </section>

      <!-- Asynchronous Daily Bhagavad Gita Shloka Card -->
      <div id="todayGitaShlokaSlot"></div>

      <!-- Day Details, Family Tithi, Vrat & Personal Note -->
      ${dayDetailsCardHtml}

      <!-- Quick Stats Grid -->
      <section class="grid-3">
        <div class="stat-card">
          <span class="stat-label">${escapeHtml(activeMonth ? activeMonth.nameHi : 'इस माह')} का अगला पर्व</span>
          <span class="stat-value" style="font-size:1.1rem;">${nextFestInMonth ? escapeHtml(nextFestInMonth.noteItems[0]) : 'माह के सभी पर्व पूर्ण'}</span>
          <span class="stat-sub">${
            nextFestInMonth
              ? `${escapeHtml(formatGregorianShort(nextFestInMonth.isoDate, d))}${
                  nextFestDays === 0
                    ? ' (इसी दिन)'
                    : nextFestDays === 1
                    ? ' (अगले दिन)'
                    : nextFestDays > 1
                    ? ` (${formatDigits(nextFestDays, d)} दिन बाद)`
                    : ''
                }`
              : 'इस माह में आगे कोई पर्व शेष नहीं'
          }</span>
        </div>

        <div class="stat-card">
          <span class="stat-label">${escapeHtml(activeMonth ? activeMonth.nameHi : 'इस माह')} के पर्व</span>
          <span class="stat-value">${formatDigits(activeMonth ? activeMonth.festivalCount : 0, d)}</span>
          <span class="stat-sub">संवत ${escapeHtml(formatDigits(activeRow.vikramYear, d))} • ${escapeHtml(activeRow.ritu || '—')}</span>
        </div>

        <div class="stat-card">
          <span class="stat-label">व्यक्तिगत संग्रह</span>
          <span class="stat-value">${formatDigits(personal.familyEvents.length, d)} परिवार तिथि</span>
          <span class="stat-sub">${formatDigits(personal.vratLog.size, d)} व्रत पूर्ण • ${formatDigits(store.bookmarks.size, d)} बुकमार्क</span>
        </div>
      </section>

      <!-- Current Month Festivals List Only -->
      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><i data-lucide="sparkles"></i> ${escapeHtml(activeMonth ? activeMonth.nameHi : 'वर्तमान')} माह के पर्व एवं व्रत</h2>
          <button type="button" class="btn btn-sm btn-soft no-print" id="viewAllFestivalsBtn">
            सभी देखें <i data-lucide="arrow-right"></i>
          </button>
        </div>
        <div class="festival-list" id="upcomingFestList">
          ${monthFestListHtml}
        </div>
      </section>

      ${bookmarksSection}
    </div>
  `;

  bindHeroBannerEvents(container, activeRow, { openDayModal, openFestivalModal, navigate });

  // Async 1: Open-Meteo Sky & Moonrise Visibility
  getSkyAndWeather(store.location.lat, store.location.lng).then((wx) => {
    const slot = container.querySelector('#todaySkyWeatherSlot');
    if (!slot || !wx) return;
    const tempPart = wx.tempC !== null ? `${formatDigits(wx.tempC, d)}°C • ` : '';
    slot.innerHTML = `<span class="badge" title="चंद्र दर्शन आकाश स्थिति">${escapeHtml(tempPart)}${escapeHtml(wx.darshanLabel)}</span>`;
  });

  // Async 2: Daily Bhagavad Gita Shloka Card
  getDailyGitaShloka(activeRow.isoDate).then((shloka) => {
    const slot = container.querySelector('#todayGitaShlokaSlot');
    if (!slot || !shloka) return;
    slot.innerHTML = `
      <section class="card stack-sm" style="border-left:4px solid var(--accent);">
        <div class="section-header" style="margin-bottom:2px;">
          <h2 class="section-title"><i data-lucide="book-open-check"></i> आज का श्रीमद्भगवद्गीता श्लोक (अध्याय ${formatDigits(shloka.chapter, d)}, श्लोक ${formatDigits(shloka.verse, d)})</h2>
          <div style="display:flex; gap:6px; flex-wrap:wrap;" class="no-print">
            <button type="button" class="btn btn-sm btn-soft" id="gitaShlokaListenBtn">
              <i data-lucide="volume-2"></i> सुनें
            </button>
            <button type="button" class="btn btn-sm" id="gitaShlokaCopyBtn">
              <i data-lucide="copy"></i> कॉपी
            </button>
            <button type="button" class="btn btn-sm" id="openFullGitaBtn">
              सभी १८ अध्याय →
            </button>
          </div>
        </div>
        <div style="font-family:var(--font-display); font-size:1.05rem; font-weight:700; white-space:pre-line; color:var(--accent);">
          ${escapeHtml(shloka.slok)}
        </div>
        <div style="font-size:0.9rem; color:var(--text-secondary); line-height:1.55;">
          <strong>भावार्थ:</strong> ${escapeHtml(shloka.hindi)}
        </div>
      </section>
    `;
    refreshIcons(slot);

    const listenBtn = slot.querySelector('#gitaShlokaListenBtn');
    listenBtn?.addEventListener('click', () => {
      const started = speakCustomText(`${shloka.slok}। भावार्थ: ${shloka.hindi}`, {
        onEnd: () => {
          listenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
          refreshIcons(listenBtn);
        }
      });
      if (started) {
        listenBtn.innerHTML = '<i data-lucide="square"></i> रोकें';
        refreshIcons(listenBtn);
      } else {
        listenBtn.innerHTML = '<i data-lucide="volume-2"></i> सुनें';
        refreshIcons(listenBtn);
      }
    });

    slot.querySelector('#gitaShlokaCopyBtn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(
          `श्रीमद्भगवद्गीता (अध्याय ${shloka.chapter}, श्लोक ${shloka.verse})\n\n${shloka.slok}\n\nभावार्थ: ${shloka.hindi}\n\n— भारतीय पंचांग (tithi.thegopal.com)`
        );
        showToast('गीता श्लोक कॉपी किया गया');
      } catch {
        showToast('कॉपी करने में त्रुटि हुई');
      }
    });

    slot.querySelector('#openFullGitaBtn')?.addEventListener('click', () => navigate('tools'));
  });

  // Async 3: Vrat Katha button if today/selected Tithi has a matching Katha
  getMatchingKathasForRow(activeRow).then((kathas) => {
    const slot = container.querySelector('#todayKathaBtnSlot');
    if (slot && kathas.length > 0) {
      slot.innerHTML = `<button type="button" class="btn btn-sm btn-primary no-print" id="todayReadKathaBtn">📖 ${escapeHtml(kathas[0].title)} पढ़ें</button>`;
      slot.querySelector('#todayReadKathaBtn')?.addEventListener('click', () => openKathaReader(kathas[0]));
    }
  });

  // Choghadiya, Hora & Gowri 6-tab switcher
  container.querySelectorAll('[data-muhurat-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      muhuratTab = btn.dataset.muhuratTab;
      container.querySelectorAll('[data-muhurat-tab]').forEach((c) => c.classList.toggle('active', c === btn));
      const grid = container.querySelector('#choghadiyaGrid');
      const set = getSlotsForTab(muhuratTab);
      if (grid) grid.innerHTML = buildMuhuratSlotsHtml(set.slots, set.active, d);
    });
  });

  container.querySelector('#todayFestYearsBtn')?.addEventListener('click', () => {
    if (openFestivalModal) openFestivalModal(activeRow);
  });

  container.querySelector('#changeCityBtn')?.addEventListener('click', () => navigate('settings'));

  container.querySelector('#backToMonthBtn')?.addEventListener('click', () => {
    store.setSelectedMonth(activeRow.monthIndex);
    navigate('calendar');
  });

  container.querySelector('#resetToTodayBtn')?.addEventListener('click', () => navigate('today'));

  container.querySelector('#prevDayBtn')?.addEventListener('click', () => {
    if (prevRow) navigate('today', `date=${encodeURIComponent(prevRow.isoDate)}`);
  });

  container.querySelector('#nextDayBtn')?.addEventListener('click', () => {
    if (nextRow) navigate('today', `date=${encodeURIComponent(nextRow.isoDate)}`);
  });

  container.querySelector('#dayIcsBtn')?.addEventListener('click', () => {
    downloadICS(activeRow);
    showToast('कैलेंडर (.ics) फाइल डाउनलोड हुई');
  });

  container.querySelector('#dayBookmarkBtn')?.addEventListener('click', () => {
    const added = store.toggleBookmark(activeRow.isoDate);
    showToast(added ? 'तारीख बुकमार्क की गई' : 'बुकमार्क हटाया गया');
    renderToday(container, { openDayModal, openFestivalModal, navigate, targetDate });
    refreshIcons(container);
  });

  container.querySelector('#dayVratBtn')?.addEventListener('click', () => {
    const done = personal.toggleVrat(activeRow.isoDate);
    showToast(done ? 'व्रत रिकॉर्ड में जोड़ा गया' : 'व्रत रिकॉर्ड से हटाया गया');
    renderToday(container, { openDayModal, openFestivalModal, navigate, targetDate });
    refreshIcons(container);
  });

  container.querySelector('#todaySaveNoteBtn')?.addEventListener('click', () => {
    const val = container.querySelector('#todayPersonalNoteInput').value;
    personal.setNote(activeRow.isoDate, val);
    showToast(val.trim() ? 'निजी नोट सेव किया गया' : 'नोट हटाया गया');
    renderToday(container, { openDayModal, openFestivalModal, navigate, targetDate });
    refreshIcons(container);
  });

  container.querySelector('#viewAllFestivalsBtn')?.addEventListener('click', () => navigate('festivals'));

  container.querySelectorAll('.festival-item[data-fest-iso]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = store.byDate.get(btn.dataset.festIso);
      if (row && openFestivalModal) openFestivalModal(row);
    });
  });

  container.querySelectorAll('.festival-item[data-day-iso]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = store.byDate.get(btn.dataset.dayIso);
      if (row) openDayModal(row);
    });
  });
}