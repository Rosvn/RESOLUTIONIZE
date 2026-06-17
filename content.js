// ============================================================
// Resolutionize - Content Script
// Applies video enhancement settings directly to video elements.
// ============================================================

(() => {
  'use strict';

  if (window.__resolutionizeContentLoaded) {
    return;
  }
  window.__resolutionizeContentLoaded = true;

  const STORAGE_KEY = 'resolutionize_settings';
  const FILTER_HOST_ID = 'resolutionize-filter-host';
  const FILTER_ID = 'resolutionize-filter';
  const STYLE_ID = 'resolutionize-runtime-styles';
  const ENHANCED_VIDEO_CLASS = 'resolutionize-enhanced-video';
  const LOW_QUALITY_THRESHOLD = 480;
  const DEBOUNCE_MS = 100;

  const DEFAULT_SETTINGS = {
    enabled: false,
    intensity: 50,
    sharpness: 50,
    contrast: 50,
    saturation: 50,
    brightness: 50,
    noiseReduction: 30,
    colorGradeMode: 1,
    vignetteStrength: 15,
    perSiteProfiles: {}
  };

  let settings = { ...DEFAULT_SETTINGS };
  const activeEngines = new Map();
  let overlayAttached = false;

  function clamp(value, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.max(min, Math.min(max, number));
  }

  function normalizeSettings(rawSettings) {
    const intensity = clamp(rawSettings.intensity, 0, 100) / 100;
    const sharpness = clamp(rawSettings.sharpness, 0, 100);
    const contrast = clamp(rawSettings.contrast, 0, 100);
    const saturation = clamp(rawSettings.saturation, 0, 100);
    const brightness = clamp(rawSettings.brightness, 0, 100);
    const noiseReduction = clamp(rawSettings.noiseReduction, 0, 100);
    const vignetteStrength = clamp(rawSettings.vignetteStrength, 0, 100);

    return {
      enabled: Boolean(rawSettings.enabled),
      intensity,
      sharpness,
      contrast: 1 + intensity * (0.08 + ((contrast - 50) / 50) * 0.35),
      saturation: 1 + intensity * (0.12 + ((saturation - 50) / 50) * 0.45),
      brightness: 1 + intensity * (((brightness - 50) / 50) * 0.25),
      noiseBlur: intensity * (noiseReduction / 100) * 1.2,
      noiseBlend: intensity * (noiseReduction / 100) * 0.35,
      cssSharpnessBoost: intensity * (sharpness / 100) * 0.18,
      cssNoiseSoftening: intensity * (noiseReduction / 100) * 0.35,
      colorGradeMode: clamp(rawSettings.colorGradeMode || 0, 0, 3),
      colorGradeIntensity: intensity * 100,
      vignetteOpacity: intensity * (vignetteStrength / 100) * 0.55
    };
  }

  function isYouTubePage() {
    const hostname = window.location.hostname;
    return hostname === 'youtu.be' || hostname.endsWith('.youtu.be') ||
      hostname === 'youtube.com' || hostname.endsWith('.youtube.com') ||
      hostname === 'youtube-nocookie.com' || hostname.endsWith('.youtube-nocookie.com');
  }

  function ensureFilterHost() {
    let host = document.getElementById(FILTER_HOST_ID);
    if (host) return host;

    const wrapper = document.createElement('div');
    wrapper.id = FILTER_HOST_ID;
    wrapper.setAttribute('aria-hidden', 'true');
    wrapper.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
    wrapper.innerHTML = RESOLUTIONIZE_FILTERS.getSVGFilterHTML();

    const root = document.body || document.documentElement;
    root.prepend(wrapper);
    return wrapper;
  }

  function ensureRuntimeStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = `
      video.${ENHANCED_VIDEO_CLASS} {
        filter: var(--resolutionize-active-filter) !important;
        will-change: filter !important;
      }
    `;

    (document.head || document.documentElement).appendChild(style);
  }

  function updateFilterDefinition() {
    ensureFilterHost();
    const normalized = normalizeSettings(settings);

    const blur = document.getElementById('resolutionize-nr-blur');
    const blend = document.getElementById('resolutionize-nr-blend');
    const sharpen = document.getElementById('resolutionize-sharpen');
    const colorGrade = document.getElementById('resolutionize-colorgrade');

    if (blur) {
      blur.setAttribute('stdDeviation', normalized.noiseBlur.toFixed(3));
    }

    if (blend) {
      const blurAmount = normalized.noiseBlend;
      blend.setAttribute('k2', (1 - blurAmount).toFixed(4));
      blend.setAttribute('k3', blurAmount.toFixed(4));
    }

    if (sharpen) {
      sharpen.setAttribute(
        'kernelMatrix',
        RESOLUTIONIZE_FILTERS.getSharpenKernel(normalized.sharpness, normalized.intensity * 100)
      );
    }

    if (colorGrade) {
      colorGrade.setAttribute(
        'values',
        RESOLUTIONIZE_FILTERS.getColorMatrix(normalized.colorGradeMode, normalized.colorGradeIntensity)
      );
    }
  }

  function buildCssFilter() {
    const normalized = normalizeSettings(settings);
    const filters = [];

    if (!isYouTubePage()) {
      filters.push(`url("#${FILTER_ID}")`);
    }

    filters.push(
      `brightness(${normalized.brightness.toFixed(3)})`,
      `contrast(${(normalized.contrast + normalized.cssSharpnessBoost).toFixed(3)})`,
      `saturate(${(normalized.saturation + normalized.cssSharpnessBoost * 0.5).toFixed(3)})`
    );

    if (isYouTubePage() && normalized.cssNoiseSoftening > 0.01) {
      filters.push(`blur(${normalized.cssNoiseSoftening.toFixed(2)}px)`);
    }

    if (normalized.colorGradeMode === 1) {
      filters.push(
        `sepia(${(normalized.intensity * 0.16).toFixed(3)})`,
        `hue-rotate(${(-8 * normalized.intensity).toFixed(2)}deg)`,
        `saturate(${(1 + normalized.intensity * 0.10).toFixed(3)})`
      );
    } else if (normalized.colorGradeMode === 2) {
      filters.push(
        `contrast(${(1 + normalized.intensity * 0.08).toFixed(3)})`,
        `saturate(${(1 + normalized.intensity * 0.25).toFixed(3)})`
      );
    } else if (normalized.colorGradeMode === 3) {
      filters.push(
        `sepia(${(normalized.intensity * 0.06).toFixed(3)})`,
        `brightness(${(1 + normalized.intensity * 0.03).toFixed(3)})`
      );
    }

    return filters.join(' ');
  }

  class ResolutionizeEngine {
    constructor(video) {
      this.video = video;
      this.originalFilter = video.style.filter || '';
      this.originalWillChange = video.style.willChange || '';
      this.originalParentPosition = '';
      this.hadEnhancedClass = false;
      this.running = false;
      this.vignette = null;
      this.rafId = null;
      this.resizeObserver = null;
    }

    start() {
      if (this.running) {
        this.update();
        return;
      }

      this.originalFilter = this.video.style.filter || '';
      this.originalWillChange = this.video.style.willChange || '';
      this.hadEnhancedClass = this.video.classList.contains(ENHANCED_VIDEO_CLASS);
      this.running = true;
      this.ensureVignette();
      this.update();
      this.watchLayout();
    }

    stop() {
      this.running = false;
      this.video.style.removeProperty('--resolutionize-original-filter');
      this.video.style.removeProperty('--resolutionize-active-filter');
      if (!this.hadEnhancedClass) {
        this.video.classList.remove(ENHANCED_VIDEO_CLASS);
      }
      this.video.style.removeProperty('filter');
      this.video.style.removeProperty('will-change');
      if (this.originalFilter) {
        this.video.style.setProperty('filter', this.originalFilter);
      }
      if (this.originalWillChange) {
        this.video.style.setProperty('will-change', this.originalWillChange);
      }
      this.unwatchLayout();

      if (this.vignette?.parentElement) {
        this.vignette.parentElement.removeChild(this.vignette);
      }
      this.vignette = null;
    }

    update() {
      if (!this.running) return;

      ensureRuntimeStyles();
      updateFilterDefinition();
      const activeFilter = buildCssFilter();
      const combinedFilter = this.originalFilter
        ? `${this.originalFilter} ${activeFilter}`
        : activeFilter;

      this.video.classList.add(ENHANCED_VIDEO_CLASS);
      this.video.style.setProperty('--resolutionize-active-filter', combinedFilter);
      this.video.style.setProperty('filter', combinedFilter, 'important');
      this.video.style.setProperty('will-change', 'filter', 'important');
      this.updateVignette();
    }

    ensureVignette() {
      const parent = this.video.parentElement;
      if (!parent || this.vignette) return;

      const computed = getComputedStyle(parent);
      if (computed.position === 'static') {
        this.originalParentPosition = parent.style.position || '';
        parent.style.position = 'relative';
      }

      this.vignette = document.createElement('div');
      this.vignette.className = 'resolutionize-vignette';
      this.vignette.style.cssText = [
        'position:absolute',
        'pointer-events:none',
        'z-index:1',
        'background:radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(0,0,0,0.5) 100%)',
        'opacity:0',
        'transition:opacity 120ms linear',
        'mix-blend-mode:multiply'
      ].join(';');
      parent.appendChild(this.vignette);
    }

    updateVignette() {
      if (!this.vignette) return;

      const normalized = normalizeSettings(settings);
      this.vignette.style.opacity = normalized.vignetteOpacity.toFixed(3);
      this.syncVignetteRect();
    }

    syncVignetteRect() {
      if (!this.vignette || !this.video.parentElement) return;

      const parentRect = this.video.parentElement.getBoundingClientRect();
      const videoRect = this.video.getBoundingClientRect();

      this.vignette.style.left = `${videoRect.left - parentRect.left + this.video.parentElement.scrollLeft}px`;
      this.vignette.style.top = `${videoRect.top - parentRect.top + this.video.parentElement.scrollTop}px`;
      this.vignette.style.width = `${videoRect.width}px`;
      this.vignette.style.height = `${videoRect.height}px`;
    }

    watchLayout() {
      this.unwatchLayout();

      if ('ResizeObserver' in window) {
        this.resizeObserver = new ResizeObserver(() => this.syncVignetteRect());
        this.resizeObserver.observe(this.video);
        if (this.video.parentElement) {
          this.resizeObserver.observe(this.video.parentElement);
        }
      }

      const tick = () => {
        if (!this.running) return;
        this.syncVignetteRect();
        this.rafId = requestAnimationFrame(tick);
      };
      tick();
    }

    unwatchLayout() {
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }

      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    destroy() {
      this.stop();
    }
  }

  function findAllVideos() {
    return Array.from(document.querySelectorAll('video'));
  }

  function attachToVideo(video) {
    if (activeEngines.has(video)) return;

    const engine = new ResolutionizeEngine(video);
    activeEngines.set(video, engine);

    if (settings.enabled) {
      engine.start();
    }

    if (!overlayAttached) {
      attachOverlay(video);
      overlayAttached = true;
    }

    checkVideoQuality(video);
    video.addEventListener('loadedmetadata', () => checkVideoQuality(video));
    video.addEventListener('resize', () => checkVideoQuality(video));
  }

  function detachFromVideo(video) {
    const engine = activeEngines.get(video);
    if (!engine) return;

    engine.destroy();
    activeEngines.delete(video);
  }

  function attachOverlay(video) {
    const parent = video.parentElement;
    if (!parent) return;

    const overlay = ResolutionizeOverlay.create(settings, (newSettings) => {
      Object.assign(settings, newSettings);
      applySettings();
      saveSettings();
    });

    parent.appendChild(overlay);
  }

  function checkVideoQuality(video) {
    const height = video.videoHeight || 0;
    const isLowQuality = height > 0 && height <= LOW_QUALITY_THRESHOLD;
    ResolutionizeOverlay.showLowQualityBadge(isLowQuality);
  }

  function applySettings() {
    if (settings.enabled) {
      updateFilterDefinition();
    }

    for (const engine of activeEngines.values()) {
      if (settings.enabled) {
        engine.start();
        engine.update();
      } else {
        engine.stop();
      }
    }

    ResolutionizeOverlay.updateSettings(settings);
  }

  function saveSettings() {
    const hostname = window.location.hostname;
    const profileSettings = { ...settings };
    delete profileSettings.perSiteProfiles;

    const toSave = {
      ...settings,
      perSiteProfiles: {
        ...settings.perSiteProfiles,
        [hostname]: profileSettings
      }
    };

    chrome.storage.sync.set({ [STORAGE_KEY]: toSave });
  }

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get([STORAGE_KEY], (result) => {
        const saved = result[STORAGE_KEY] || {};
        settings = { ...DEFAULT_SETTINGS, ...saved };

        const hostname = window.location.hostname;
        if (settings.perSiteProfiles?.[hostname]) {
          Object.assign(settings, settings.perSiteProfiles[hostname]);
        }

        resolve(settings);
      });
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes[STORAGE_KEY]) return;

    const newVal = changes[STORAGE_KEY].newValue || {};
    const hostname = window.location.hostname;
    settings = { ...DEFAULT_SETTINGS, ...newVal };

    if (settings.perSiteProfiles?.[hostname]) {
      Object.assign(settings, settings.perSiteProfiles[hostname]);
    }

    applySettings();
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.action) {
      case 'toggle':
        settings.enabled = !settings.enabled;
        applySettings();
        saveSettings();
        sendResponse({ enabled: settings.enabled });
        break;

      case 'cycleColorGrade':
        settings.colorGradeMode = (settings.colorGradeMode % 3) + 1;
        applySettings();
        saveSettings();
        sendResponse({ colorGradeMode: settings.colorGradeMode });
        break;

      case 'intensityUp':
        settings.intensity = Math.min(100, settings.intensity + 10);
        applySettings();
        saveSettings();
        sendResponse({ intensity: settings.intensity });
        break;

      case 'intensityDown':
        settings.intensity = Math.max(0, settings.intensity - 10);
        applySettings();
        saveSettings();
        sendResponse({ intensity: settings.intensity });
        break;

      case 'getSettings':
        sendResponse({ ...settings });
        break;

      case 'updateSettings':
        Object.assign(settings, message.settings);
        applySettings();
        if (message.persist !== false) {
          saveSettings();
        }
        sendResponse({ success: true });
        break;

      case 'getVideoInfo': {
        const videos = findAllVideos();
        const info = videos.map((video) => ({
          width: video.videoWidth,
          height: video.videoHeight,
          duration: video.duration,
          enhanced: activeEngines.get(video)?.running || false,
          currentSrc: video.currentSrc ? video.currentSrc.substring(0, 100) : 'N/A'
        }));
        sendResponse({ videos: info, videoCount: videos.length });
        break;
      }

      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }

    return true;
  });

  function scanAndAttach() {
    for (const video of Array.from(activeEngines.keys())) {
      if (!video.isConnected) {
        detachFromVideo(video);
      }
    }

    if (!document.getElementById('resolutionize-overlay')) {
      overlayAttached = false;
    }

    for (const video of findAllVideos()) {
      attachToVideo(video);
    }
  }

  const observer = new MutationObserver((mutations) => {
    let shouldScan = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.tagName === 'VIDEO' || node.querySelector('video')) {
          shouldScan = true;
          break;
        }
      }
      if (shouldScan) break;
    }

    if (shouldScan) {
      clearTimeout(scanAndAttach._timer);
      scanAndAttach._timer = setTimeout(scanAndAttach, DEBOUNCE_MS);
    }
  });

  async function init() {
    await loadSettings();
    ensureFilterHost();
    scanAndAttach();

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }

    setInterval(scanAndAttach, 3000);
    console.log('[Resolutionize] Content script initialized', settings.enabled ? '(active)' : '(standby)');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
