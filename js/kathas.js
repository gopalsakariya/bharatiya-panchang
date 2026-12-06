import { escapeHtml, showToast, refreshIcons } from './utils.js';
import { speakCustomText, stopSpeaking, isSpeaking } from './voice.js';

let cachedKathas = null;

export async function loadKathas() {
  if (cachedKathas) return cachedKathas;
  try {
    const res = await fetch('./data/kathas.json');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        cachedKathas = data;
        return cachedKathas;
      }
    }
  } catch {
    // offline fallback empty
  }
  return [];
}

/**
 * Find Vrat Kathas / Aartis matching a specific calendar date row
 */
export async function getMatchingKathasForRow(row) {
  if (!row) return [];
  const all = await loadKathas();
  const rowTithis = String(row.tithi || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const notesLower = String(row.combinedNotes || '').toLowerCase();

  return all.filter((k) => {
    const tithiMatch = Array.isArray(k.matchTithis) && k.matchTithis.some((t) => rowTithis.includes(t));
    const kwMatch =
      notesLower &&
      Array.isArray(k.keywords) &&
      k.keywords.some((kw) => notesLower.includes(kw.toLowerCase()));
    return tithiMatch || kwMatch;
  });
}

/**
 * Open Offline Vrat Katha / Chalisa / Aarti Reader Modal
 */
export function openKathaReader(katha) {
  const dialog = document.getElementById('kathaModal');
  const titleEl = document.getElementById('kathaModalTitle');
  const catEl = document.getElementById('kathaModalCategory');
  const bodyEl = document.getElementById('kathaModalBody');
  const closeBtn = document.getElementById('kathaModalCloseBtn');
  if (!dialog || !titleEl || !bodyEl || !katha) return;

  let fontSizeRem = 1.02;

  catEl.textContent = katha.category || 'व्रत कथा';
  titleEl.textContent = katha.title;

  const renderBody = () => {
    bodyEl.innerHTML = `
      <div class="detail-kv" style="border-left:3px solid var(--accent); font-size:0.86rem; color:var(--text-secondary);">
        ${escapeHtml(katha.summary)}
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn btn-sm" id="kathaFontMinusBtn" aria-label="फ़ॉन्ट छोटा करें">A-</button>
          <button type="button" class="btn btn-sm" id="kathaFontPlusBtn" aria-label="फ़ॉन्ट बड़ा करें">A+</button>
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn btn-sm btn-soft" id="kathaListenBtn">
            <i data-lucide="volume-2"></i> कथा सुनें
          </button>
          <button type="button" class="btn btn-sm" id="kathaCopyBtn">
            <i data-lucide="copy"></i> कॉपी
          </button>
        </div>
      </div>

      <div id="kathaTextContent" style="font-family:var(--font-display); font-size:${fontSizeRem}rem; line-height:1.78; white-space:pre-line; background:var(--bg-elevated); padding:16px; border-radius:14px; border:1px solid var(--border-subtle);">
        ${escapeHtml(katha.body)}
      </div>
    `;

    bodyEl.querySelector('#kathaFontMinusBtn')?.addEventListener('click', () => {
      fontSizeRem = Math.max(0.86, +(fontSizeRem - 0.1).toFixed(2));
      const el = bodyEl.querySelector('#kathaTextContent');
      if (el) el.style.fontSize = `${fontSizeRem}rem`;
    });

    bodyEl.querySelector('#kathaFontPlusBtn')?.addEventListener('click', () => {
      fontSizeRem = Math.min(1.45, +(fontSizeRem + 0.1).toFixed(2));
      const el = bodyEl.querySelector('#kathaTextContent');
      if (el) el.style.fontSize = `${fontSizeRem}rem`;
    });

    const listenBtn = bodyEl.querySelector('#kathaListenBtn');
    listenBtn?.addEventListener('click', () => {
      const started = speakCustomText(`${katha.title}। ${katha.body}`, {
        onEnd: () => {
          listenBtn.innerHTML = '<i data-lucide="volume-2"></i> कथा सुनें';
          refreshIcons(listenBtn);
        }
      });
      if (started) {
        listenBtn.innerHTML = '<i data-lucide="square"></i> रोकें';
        refreshIcons(listenBtn);
      } else {
        listenBtn.innerHTML = '<i data-lucide="volume-2"></i> कथा सुनें';
        refreshIcons(listenBtn);
      }
    });

    bodyEl.querySelector('#kathaCopyBtn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(`${katha.title}\n\n${katha.body}\n\n— भारतीय पंचांग (tithi.thegopal.com)`);
        showToast('कथा क्लिपबोर्ड पर कॉपी हुई');
      } catch {
        showToast('कॉपी करने में त्रुटि हुई');
      }
    });

    refreshIcons(bodyEl);
  };

  renderBody();

  if (closeBtn) {
    closeBtn.onclick = () => {
      if (isSpeaking()) stopSpeaking();
      dialog.close();
    };
  }
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      if (isSpeaking()) stopSpeaking();
      dialog.close();
    }
  };

  if (!dialog.open) dialog.showModal();
}