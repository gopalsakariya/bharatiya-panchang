import { store } from '../store.js';
import { personal } from '../personal.js';
import {
  POSTER_FORMATS,
  createDefaultPosterState,
  renderPosterCanvas,
  renderPosterControls,
  bindPosterControlEvents,
  canvasToPngBlob
} from '../shareCard.js';
import { escapeHtml, formatDigits, showToast, refreshIcons } from '../utils.js';

let previewExpanded = false;

export function renderPoster(container, { navigate, targetDate = '', params = new URLSearchParams() }) {
  const row = (targetDate && store.byDate.get(targetDate)) || store.getTodayRow();
  if (!row) {
    container.innerHTML = `
      <div class="empty-state">
        <i data-lucide="image-off"></i>
        <p>पोस्टर के लिए तिथि डेटा उपलब्ध नहीं है।</p>
      </div>
    `;
    return;
  }

  const d = store.useDevanagariDigits;
  const focusFestival = params.get('fest') === '1';
  const familyEvents = personal.getFamilyEventsForRow(row);

  const options = {
    theme: store.theme,
    location: store.location,
    useDev: d,
    familyEvents,
    focusFestival
  };

  let state = createDefaultPosterState(row, options);

  container.innerHTML = `
    <div class="poster-page-shell stack-md">
      <!-- Top Back & Reset Bar -->
      <div class="poster-page-topbar">
        <button type="button" class="btn btn-sm" id="posterPageBackBtn">
          <i data-lucide="arrow-left"></i> वापस
        </button>
        <div style="text-align:center; min-width:0; flex:1;">
          <div style="font-weight:800; font-size:0.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            WhatsApp पोस्टर स्टूडियो
          </div>
          <div style="font-size:0.74rem; color:var(--text-secondary);">
            ${escapeHtml(row.monthHi)} • तिथि ${escapeHtml(formatDigits(row.tithi, d))}
          </div>
        </div>
        <button type="button" class="btn btn-sm" id="posterPageResetBtn" title="डिफ़ॉल्ट रीसेट करें">
          <i data-lucide="rotate-ccw"></i> रीसेट
        </button>
      </div>

      <!-- Live Preview Card (Scrolls naturally so all edit controls below stay 100% visible) -->
      <section class="poster-page-preview-card" id="posterPagePreviewCard">
        <div class="poster-page-canvas-wrap ${previewExpanded ? 'is-expanded' : ''}" id="posterPageCanvasWrap">
          <canvas id="posterPageCanvas" width="1080" height="1350"></canvas>
        </div>
        <button type="button" class="btn btn-sm btn-soft" id="posterToggleSizeBtn">
          <i data-lucide="${previewExpanded ? 'minimize-2' : 'maximize-2'}"></i>
          <span>${previewExpanded ? 'प्रीव्यू छोटा करें' : 'बड़ा प्रीव्यू देखें'}</span>
        </button>
      </section>

      <!-- Full Scrollable Customization Controls -->
      <section class="stack-sm" id="posterPageControls"></section>

      <!-- Bottom Fixed Preview-Jump, Share & Download Bar -->
      <div class="poster-page-bottom-bar">
        <button type="button" class="btn btn-soft" id="posterPageTopBtn" title="ऊपर प्रीव्यू देखें">
          <i data-lucide="arrow-up"></i> प्रीव्यू
        </button>
        <button type="button" class="btn btn-primary" id="posterPageShareBtn">
          <i data-lucide="share-2"></i> WhatsApp शेयर
        </button>
        <button type="button" class="btn" id="posterPageDownloadBtn">
          <i data-lucide="download"></i> PNG सेव
        </button>
      </div>
    </div>
  `;

  const canvas = container.querySelector('#posterPageCanvas');
  const controlsEl = container.querySelector('#posterPageControls');
  const canvasWrap = container.querySelector('#posterPageCanvasWrap');
  const sizeBtn = container.querySelector('#posterToggleSizeBtn');

  const syncWrapAspect = () => {
    const fmt = POSTER_FORMATS[state.formatId] || POSTER_FORMATS.portrait;
    if (canvasWrap) {
      canvasWrap.style.aspectRatio = fmt.ratioCss;
    }
  };

  const redraw = () => {
    try {
      syncWrapAspect();
      renderPosterCanvas(canvas, state);
    } catch (err) {
      console.error('Poster canvas error:', err);
    }
  };

  const rebuildControls = () => {
    controlsEl.innerHTML = renderPosterControls(state);
    bindPosterControlEvents(controlsEl, state, {
      onStateChange: redraw,
      onFormatChange: () => {
        rebuildControls();
        redraw();
      },
      onTemplateChange: () => {
        rebuildControls();
        redraw();
      }
    });
    refreshIcons(controlsEl);
  };

  rebuildControls();
  redraw();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => redraw()).catch(() => {});
  }

  container.querySelector('#posterPageBackBtn')?.addEventListener('click', () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate('calendar');
    }
  });

  container.querySelector('#posterPageTopBtn')?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  sizeBtn?.addEventListener('click', () => {
    previewExpanded = !previewExpanded;
    canvasWrap?.classList.toggle('is-expanded', previewExpanded);
    sizeBtn.innerHTML = `
      <i data-lucide="${previewExpanded ? 'minimize-2' : 'maximize-2'}"></i>
      <span>${previewExpanded ? 'प्रीव्यू छोटा करें' : 'बड़ा प्रीव्यू देखें'}</span>
    `;
    refreshIcons(sizeBtn);
  });

  container.querySelector('#posterPageResetBtn')?.addEventListener('click', () => {
    state = createDefaultPosterState(row, options);
    rebuildControls();
    redraw();
    showToast('पोस्टर डिफ़ॉल्ट सेटिंग पर रीसेट हुआ');
  });

  const downloadBtn = container.querySelector('#posterPageDownloadBtn');
  downloadBtn?.addEventListener('click', async () => {
    const blob = await canvasToPngBlob(canvas);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panchang-${state.formatId}-${row.isoDate}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('WhatsApp पोस्टर (PNG) डाउनलोड हुआ!');
  });

  container.querySelector('#posterPageShareBtn')?.addEventListener('click', async () => {
    try {
      const blob = await canvasToPngBlob(canvas);
      if (!blob) return;
      const fileName = `panchang-${state.formatId}-${row.isoDate}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: state.titleText,
          text: `${state.titleText}\n${state.samvatText}\n${state.watermarkText}`,
          files: [file]
        });
        return;
      }

      downloadBtn?.click();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showToast('शेयर करने में त्रुटि हुई');
      }
    }
  });
}