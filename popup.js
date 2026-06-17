// ============================================================
// Resolutionize — Popup Script
// Manages UI state, settings sync, and communication
// ============================================================

(() => {
  'use strict';

  const STORAGE_KEY = 'resolutionize_settings';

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

  const SLIDER_KEYS = [
    'intensity', 'sharpness', 'contrast', 
    'saturation', 'brightness', 'noiseReduction', 'vignetteStrength'
  ];

  let settings = { ...DEFAULT_SETTINGS };
  let currentTabHostname = '';
  let debounceTimer = null;

  // ---- DOM Elements ----
  const elements = {};

  function initElements() {
    elements.masterToggle = document.getElementById('master-toggle');
    elements.status = document.getElementById('popup-status');
    elements.statusText = document.getElementById('popup-status-text');
    elements.videoInfo = document.getElementById('video-info');
    elements.videoInfoText = document.getElementById('video-info-text');
    elements.profileSite = document.getElementById('profile-site');
    elements.profileSave = document.getElementById('profile-save');
    elements.profileReset = document.getElementById('profile-reset');

    // Sliders
    for (const key of SLIDER_KEYS) {
      elements[`slider_${key}`] = document.getElementById(`slider-${key}`);
      elements[`value_${key}`] = document.getElementById(`${key}-value`);
    }

    // Grade cards
    elements.gradeCards = document.querySelectorAll('.grade-card');

    // Preset buttons
    elements.presetBtns = document.querySelectorAll('.preset-btn');
  }

  // ---- Settings Persistence ----
  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get([STORAGE_KEY], (result) => {
        const saved = result[STORAGE_KEY] || {};
        settings = { ...DEFAULT_SETTINGS, ...saved };

        // Apply per-site profile if exists
        if (currentTabHostname && settings.perSiteProfiles && settings.perSiteProfiles[currentTabHostname]) {
          const profile = settings.perSiteProfiles[currentTabHostname];
          Object.assign(settings, profile);
        }

        resolve(settings);
      });
    });
  }

  function saveSettings() {
    const snapshot = {
      ...settings,
      perSiteProfiles: { ...(settings.perSiteProfiles || {}) }
    };

    // Notify the page immediately so sliders and grade changes feel live.
    sendToContentScript({ action: 'updateSettings', settings: snapshot, persist: false });

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const toSave = {
        ...snapshot,
        perSiteProfiles: { ...(snapshot.perSiteProfiles || {}) }
      };

      // Update per-site profile
      if (currentTabHostname) {
        const profileSettings = { ...snapshot };
        delete profileSettings.perSiteProfiles;
        toSave.perSiteProfiles = {
          ...(snapshot.perSiteProfiles || {}),
          [currentTabHostname]: profileSettings
        };
      }

      chrome.storage.sync.set({ [STORAGE_KEY]: toSave });
    }, 80);
  }

  // ---- UI Updates ----
  function updateUI() {
    // Toggle
    elements.masterToggle.checked = settings.enabled;
    
    // Status
    elements.status.className = `popup-status ${settings.enabled ? 'active' : 'inactive'}`;
    elements.statusText.textContent = settings.enabled ? 'Active' : 'Inactive';

    // Sliders
    for (const key of SLIDER_KEYS) {
      const slider = elements[`slider_${key}`];
      const display = elements[`value_${key}`];
      if (slider && display) {
        slider.value = settings[key];
        display.textContent = settings[key] + '%';
      }
    }

    // Color grade cards
    elements.gradeCards.forEach(card => {
      const grade = parseInt(card.dataset.grade);
      card.classList.toggle('active', grade === settings.colorGradeMode);
    });

    // Preset buttons
    elements.presetBtns.forEach(btn => {
      const val = parseInt(btn.dataset.preset);
      btn.classList.toggle('active', val === settings.intensity);
    });

    // Site profile
    elements.profileSite.textContent = currentTabHostname || '—';
  }

  // ---- Event Handlers ----
  function attachEvents() {
    // Master toggle
    elements.masterToggle.addEventListener('change', () => {
      settings.enabled = elements.masterToggle.checked;
      updateUI();
      saveSettings();
    });

    // Sliders
    for (const key of SLIDER_KEYS) {
      const slider = elements[`slider_${key}`];
      if (slider) {
        slider.addEventListener('input', () => {
          settings[key] = parseInt(slider.value);
          elements[`value_${key}`].textContent = settings[key] + '%';

          // Update preset button highlights for intensity
          if (key === 'intensity') {
            elements.presetBtns.forEach(btn => {
              btn.classList.toggle('active', parseInt(btn.dataset.preset) === settings[key]);
            });
          }

          saveSettings();
        });
      }
    }

    // Grade cards
    elements.gradeCards.forEach(card => {
      card.addEventListener('click', () => {
        const grade = parseInt(card.dataset.grade);
        settings.colorGradeMode = (settings.colorGradeMode === grade) ? 0 : grade;
        updateUI();
        saveSettings();
      });
    });

    // Preset buttons
    elements.presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        settings.intensity = parseInt(btn.dataset.preset);
        updateUI();
        saveSettings();
      });
    });

    // Profile save
    elements.profileSave.addEventListener('click', () => {
      if (!currentTabHostname) return;
      
      const profileSettings = { ...settings };
      delete profileSettings.perSiteProfiles;
      
      settings.perSiteProfiles = settings.perSiteProfiles || {};
      settings.perSiteProfiles[currentTabHostname] = profileSettings;
      
      saveSettings();

      // Visual feedback
      elements.profileSave.textContent = 'Saved ✓';
      elements.profileSave.style.borderColor = 'rgba(76, 175, 80, 0.5)';
      elements.profileSave.style.color = '#4caf50';
      setTimeout(() => {
        elements.profileSave.textContent = 'Save';
        elements.profileSave.style.borderColor = '';
        elements.profileSave.style.color = '';
      }, 1500);
    });

    // Profile reset
    elements.profileReset.addEventListener('click', () => {
      if (!currentTabHostname) return;
      
      if (settings.perSiteProfiles && settings.perSiteProfiles[currentTabHostname]) {
        delete settings.perSiteProfiles[currentTabHostname];
      }
      
      // Reset to defaults (keeping enabled state and perSiteProfiles)
      const keepEnabled = settings.enabled;
      const keepProfiles = settings.perSiteProfiles;
      Object.assign(settings, DEFAULT_SETTINGS);
      settings.enabled = keepEnabled;
      settings.perSiteProfiles = keepProfiles;
      
      updateUI();
      saveSettings();

      // Visual feedback
      elements.profileReset.textContent = 'Reset ✓';
      setTimeout(() => {
        elements.profileReset.textContent = 'Reset';
      }, 1500);
    });
  }

  // ---- Communication ----
  async function sendToContentScript(message) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        try {
          await chrome.tabs.sendMessage(tab.id, message);
        } catch (e) {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['scripts/shaders.js', 'scripts/overlay.js', 'scripts/content.js']
          });
          setTimeout(() => {
            chrome.tabs.sendMessage(tab.id, message).catch(() => {});
          }, 150);
        }
      }
    } catch (e) {
      // Content script not available
    }
  }

  async function getVideoInfo() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) return;

      chrome.tabs.sendMessage(tab.id, { action: 'getVideoInfo' }, (response) => {
        if (chrome.runtime.lastError || !response) {
          elements.videoInfo.className = 'video-info';
          elements.videoInfoText.textContent = 'No video detected on this page';
          return;
        }

        if (response.videoCount > 0) {
          const v = response.videos[0];
          const isLowQuality = v.height > 0 && v.height <= 480;
          
          elements.videoInfo.className = `video-info detected ${isLowQuality ? 'low-quality' : ''}`;
          
          let text = `Video detected: ${v.width}×${v.height}`;
          if (isLowQuality) {
            text += ' — Low quality!';
          }
          elements.videoInfoText.textContent = text;
        } else {
          elements.videoInfo.className = 'video-info';
          elements.videoInfoText.textContent = 'No video detected on this page';
        }
      });
    } catch (e) {
      elements.videoInfo.className = 'video-info';
      elements.videoInfoText.textContent = 'Unable to scan page';
    }
  }

  // ---- Init ----
  async function init() {
    initElements();

    // Get current tab hostname
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.url) {
        try {
          currentTabHostname = new URL(tab.url).hostname;
        } catch (e) {
          currentTabHostname = '';
        }
      }
    } catch (e) {
      currentTabHostname = '';
    }

    await loadSettings();
    updateUI();
    attachEvents();
    getVideoInfo();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
