// ============================================================
// Resolutionize — Floating Overlay UI
// Water-vibe glassmorphism control bar on the video player
// ============================================================

var ResolutionizeOverlay = window.ResolutionizeOverlay || (() => {
  let overlayElement = null;
  let isMinimized = false;
  let isDragging = false;
  let autoHideTimer = null;
  let dragOffset = { x: 0, y: 0 };
  let currentSettings = null;
  let onSettingsChange = null;

  // SVG Icons
  const ICONS = {
    power: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>`,
    palette: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="13.5" cy="6.5" r="0.5" fill="currentColor"/><circle cx="17.5" cy="10.5" r="0.5" fill="currentColor"/><circle cx="8.5" cy="7.5" r="0.5" fill="currentColor"/><circle cx="6.5" cy="12" r="0.5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
    sliders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`,
    warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    chevronDown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>`,
    chevronUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="18 15 12 9 6 15"/></svg>`,
    grip: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>`
  };

  const COLOR_GRADE_NAMES = ['None', 'Cinematic', 'Vivid', 'Natural'];
  const COLOR_GRADE_COLORS = ['#888', '#e87c1e', '#7c4dff', '#4caf50'];
  const PRESET_VALUES = { Light: 25, Medium: 50, Heavy: 75, Ultra: 100 };

  function injectStyles() {
    if (document.getElementById('resolutionize-overlay-styles')) return;

    const style = document.createElement('style');
    style.id = 'resolutionize-overlay-styles';
    style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
      
      /* ---- Water ripple animation ---- */
      @keyframes resolutionize-ripple {
        0% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }
      
      @keyframes resolutionize-pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.6; transform: scale(1.1); }
      }
      
      @keyframes resolutionize-glow {
        0%, 100% { box-shadow: 0 0 8px rgba(0, 200, 255, 0.3); }
        50% { box-shadow: 0 0 20px rgba(0, 200, 255, 0.6); }
      }
      
      @keyframes resolutionize-slideIn {
        from { opacity: 0; transform: translateY(-12px) scale(0.96); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      
      @keyframes resolutionize-fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      @keyframes resolutionize-badgePulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(255, 82, 82, 0.5); }
        50% { box-shadow: 0 0 0 6px rgba(255, 82, 82, 0); }
      }

      #resolutionize-overlay {
        position: absolute;
        top: 12px;
        right: 12px;
        z-index: 2147483647;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 12px;
        color: #e0f0ff;
        pointer-events: auto;
        animation: resolutionize-slideIn 0.4s cubic-bezier(0.16, 1, 0.3, 1);
        transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        user-select: none;
        -webkit-user-select: none;
      }
      
      #resolutionize-overlay.resolutionize-hidden {
        opacity: 0;
        pointer-events: none;
        transform: translateY(-8px) scale(0.98);
      }

      #resolutionize-overlay * {
        box-sizing: border-box;
      }

      .resolutionize-panel {
        background: linear-gradient(135deg,
          rgba(10, 25, 47, 0.60),
          rgba(0, 40, 70, 0.55),
          rgba(5, 30, 55, 0.60)
        );
        background-size: 300% 300%;
        animation: resolutionize-ripple 8s ease infinite;
        backdrop-filter: blur(24px) saturate(1.4);
        -webkit-backdrop-filter: blur(24px) saturate(1.4);
        border: 1px solid rgba(100, 200, 255, 0.15);
        border-radius: 16px;
        padding: 10px 14px;
        box-shadow:
          0 8px 32px rgba(0, 0, 0, 0.4),
          0 2px 8px rgba(0, 0, 0, 0.2),
          inset 0 1px 0 rgba(255, 255, 255, 0.06);
        min-width: 280px;
      }

      .resolutionize-header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding-bottom: 8px;
        border-bottom: 1px solid rgba(100, 200, 255, 0.1);
        cursor: grab;
      }

      .resolutionize-header:active {
        cursor: grabbing;
      }

      .resolutionize-grip {
        width: 14px;
        height: 14px;
        opacity: 0.35;
        flex-shrink: 0;
        transition: opacity 0.2s;
      }

      .resolutionize-header:hover .resolutionize-grip {
        opacity: 0.7;
      }

      .resolutionize-title {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.5px;
        text-transform: uppercase;
        background: linear-gradient(90deg, #00c8ff, #7c4dff);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        flex: 1;
      }

      .resolutionize-toggle-btn {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        border: 1.5px solid rgba(100, 200, 255, 0.25);
        background: rgba(0, 200, 255, 0.08);
        color: #6ab7ff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        padding: 0;
        flex-shrink: 0;
      }

      .resolutionize-toggle-btn svg {
        width: 15px;
        height: 15px;
      }

      .resolutionize-toggle-btn:hover {
        background: rgba(0, 200, 255, 0.2);
        border-color: rgba(0, 200, 255, 0.5);
        transform: scale(1.1);
        box-shadow: 0 0 12px rgba(0, 200, 255, 0.3);
      }

      .resolutionize-toggle-btn.active {
        background: rgba(0, 200, 255, 0.25);
        border-color: #00c8ff;
        color: #00e5ff;
        animation: resolutionize-glow 2s ease-in-out infinite;
      }

      .resolutionize-collapse-btn {
        width: 24px;
        height: 24px;
        border-radius: 6px;
        border: none;
        background: rgba(255, 255, 255, 0.05);
        color: #6ab7ff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s;
        padding: 0;
        flex-shrink: 0;
      }

      .resolutionize-collapse-btn svg {
        width: 14px;
        height: 14px;
      }

      .resolutionize-collapse-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        transform: scale(1.1);
      }

      .resolutionize-body {
        padding-top: 10px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        overflow: hidden;
        transition: max-height 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s;
        max-height: 500px;
        opacity: 1;
      }

      .resolutionize-body.collapsed {
        max-height: 0;
        opacity: 0;
        padding-top: 0;
      }

      /* ---- Color Grade Section ---- */
      .resolutionize-section-label {
        font-size: 10px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.8px;
        color: rgba(160, 210, 255, 0.6);
        margin-bottom: 4px;
      }

      .resolutionize-grade-btns {
        display: flex;
        gap: 6px;
      }

      .resolutionize-grade-btn {
        flex: 1;
        padding: 6px 4px;
        border-radius: 10px;
        border: 1.5px solid rgba(100, 200, 255, 0.12);
        background: rgba(255, 255, 255, 0.04);
        color: #8bb8d8;
        font-family: 'Inter', sans-serif;
        font-size: 10px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        text-align: center;
        letter-spacing: 0.3px;
      }

      .resolutionize-grade-btn:hover {
        background: rgba(100, 200, 255, 0.1);
        border-color: rgba(100, 200, 255, 0.3);
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      }

      .resolutionize-grade-btn.active {
        border-color: var(--grade-color, #00c8ff);
        background: rgba(100, 200, 255, 0.15);
        color: #fff;
        box-shadow: 0 0 12px rgba(0, 200, 255, 0.15);
      }

      /* ---- Intensity Slider ---- */
      .resolutionize-slider-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .resolutionize-slider-wrap {
        flex: 1;
        position: relative;
      }

      .resolutionize-slider {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 5px;
        border-radius: 4px;
        background: linear-gradient(90deg,
          rgba(0, 200, 255, 0.15),
          rgba(0, 200, 255, 0.3)
        );
        outline: none;
        transition: background 0.3s;
      }

      .resolutionize-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: linear-gradient(135deg, #00c8ff, #7c4dff);
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(0, 200, 255, 0.4);
        border: 2px solid rgba(255, 255, 255, 0.2);
        transition: transform 0.2s, box-shadow 0.2s;
      }

      .resolutionize-slider::-webkit-slider-thumb:hover {
        transform: scale(1.2);
        box-shadow: 0 2px 16px rgba(0, 200, 255, 0.6);
      }

      .resolutionize-slider-value {
        font-size: 11px;
        font-weight: 700;
        color: #00c8ff;
        min-width: 32px;
        text-align: right;
        font-variant-numeric: tabular-nums;
      }

      /* ---- Preset Buttons ---- */
      .resolutionize-presets {
        display: flex;
        gap: 4px;
      }

      .resolutionize-preset-btn {
        flex: 1;
        padding: 5px 2px;
        border-radius: 8px;
        border: 1px solid rgba(100, 200, 255, 0.1);
        background: rgba(255, 255, 255, 0.03);
        color: #7aa8c8;
        font-family: 'Inter', sans-serif;
        font-size: 9px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s;
        text-align: center;
        text-transform: uppercase;
        letter-spacing: 0.4px;
      }

      .resolutionize-preset-btn:hover {
        background: rgba(0, 200, 255, 0.08);
        border-color: rgba(0, 200, 255, 0.25);
        color: #b0dfff;
        transform: scale(1.03);
      }

      .resolutionize-preset-btn.active {
        background: rgba(0, 200, 255, 0.15);
        border-color: rgba(0, 200, 255, 0.4);
        color: #00e5ff;
      }

      /* ---- Low Quality Badge ---- */
      .resolutionize-low-quality {
        display: none;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;
        border-radius: 10px;
        background: rgba(255, 82, 82, 0.12);
        border: 1px solid rgba(255, 82, 82, 0.25);
        font-size: 10px;
        font-weight: 600;
        color: #ff8a80;
        animation: resolutionize-badgePulse 2s ease-in-out infinite;
      }

      .resolutionize-low-quality.visible {
        display: flex;
      }

      .resolutionize-low-quality svg {
        width: 14px;
        height: 14px;
        color: #ff5252;
      }

      /* ---- Keyboard Hints ---- */
      .resolutionize-shortcuts {
        display: flex;
        gap: 8px;
        justify-content: center;
        flex-wrap: wrap;
      }

      .resolutionize-kbd {
        font-size: 9px;
        color: rgba(160, 210, 255, 0.4);
        display: flex;
        align-items: center;
        gap: 3px;
      }

      .resolutionize-kbd kbd {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 3px;
        padding: 1px 4px;
        font-family: 'Inter', monospace;
        font-size: 8px;
      }

      /* ---- Minimized State ---- */
      #resolutionize-overlay.minimized .resolutionize-panel {
        min-width: auto;
        padding: 6px 10px;
      }

      #resolutionize-overlay.minimized .resolutionize-body,
      #resolutionize-overlay.minimized .resolutionize-title,
      #resolutionize-overlay.minimized .resolutionize-collapse-btn,
      #resolutionize-overlay.minimized .resolutionize-grip {
        display: none;
      }
    `;

    document.head.appendChild(style);
  }

  function create(settings, callback) {
    if (overlayElement) return overlayElement;

    currentSettings = { ...settings };
    onSettingsChange = callback;

    injectStyles();

    overlayElement = document.createElement('div');
    overlayElement.id = 'resolutionize-overlay';
    render();
    setupDrag();
    setupAutoHide();

    return overlayElement;
  }

  function render() {
    if (!overlayElement) return;

    const isActive = currentSettings.enabled;
    const gradeIdx = currentSettings.colorGradeMode || 0;
    const intensity = currentSettings.intensity || 50;

    // Find active preset
    let activePreset = '';
    for (const [name, val] of Object.entries(PRESET_VALUES)) {
      if (intensity === val) activePreset = name;
    }

    overlayElement.innerHTML = `
      <div class="resolutionize-panel">
        <div class="resolutionize-header" id="resolutionize-drag-handle">
          <span class="resolutionize-grip">${ICONS.grip}</span>
          <span class="resolutionize-title">Resolutionize</span>
          <button class="resolutionize-toggle-btn ${isActive ? 'active' : ''}" id="resolutionize-toggle" title="Toggle Enhancement (Alt+R)">
            ${ICONS.power}
          </button>
          <button class="resolutionize-collapse-btn" id="resolutionize-collapse" title="Collapse">
            ${isMinimized ? ICONS.chevronDown : ICONS.chevronUp}
          </button>
        </div>
        <div class="resolutionize-body ${isMinimized ? 'collapsed' : ''}">
          <!-- Color Grading -->
          <div>
            <div class="resolutionize-section-label">${ICONS.palette.replace('viewBox', 'width="10" height="10" viewBox')} Color Grade</div>
            <div class="resolutionize-grade-btns">
              ${[1, 2, 3].map(i => `
                <button class="resolutionize-grade-btn ${gradeIdx === i ? 'active' : ''}" 
                        data-grade="${i}" 
                        style="--grade-color: ${COLOR_GRADE_COLORS[i]}"
                        title="${COLOR_GRADE_NAMES[i]}">
                  ${COLOR_GRADE_NAMES[i]}
                </button>
              `).join('')}
            </div>
          </div>
          
          <!-- Intensity Slider -->
          <div>
            <div class="resolutionize-section-label">Intensity</div>
            <div class="resolutionize-slider-row">
              <div class="resolutionize-slider-wrap">
                <input type="range" class="resolutionize-slider" id="resolutionize-intensity" 
                       min="0" max="100" value="${intensity}">
              </div>
              <span class="resolutionize-slider-value" id="resolutionize-intensity-val">${intensity}%</span>
            </div>
            <div class="resolutionize-presets">
              ${Object.entries(PRESET_VALUES).map(([name, val]) => `
                <button class="resolutionize-preset-btn ${activePreset === name ? 'active' : ''}" 
                        data-preset="${val}">${name}</button>
              `).join('')}
            </div>
          </div>
          
          <!-- Low Quality Warning -->
          <div class="resolutionize-low-quality" id="resolutionize-low-quality-badge">
            ${ICONS.warning} <span>Low Quality Detected — Enhancement Recommended</span>
          </div>
          
          <!-- Keyboard Shortcuts -->
          <div class="resolutionize-shortcuts">
            <span class="resolutionize-kbd"><kbd>Alt</kbd>+<kbd>R</kbd> Toggle</span>
            <span class="resolutionize-kbd"><kbd>Alt</kbd>+<kbd>G</kbd> Grade</span>
            <span class="resolutionize-kbd"><kbd>Alt</kbd>+<kbd>↑↓</kbd> Level</span>
          </div>
        </div>
      </div>
    `;

    // Attach event listeners
    attachEvents();
  }

  function attachEvents() {
    // Toggle button
    const toggleBtn = overlayElement.querySelector('#resolutionize-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        currentSettings.enabled = !currentSettings.enabled;
        emitChange();
        render();
      });
    }

    // Collapse button
    const collapseBtn = overlayElement.querySelector('#resolutionize-collapse');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        isMinimized = !isMinimized;
        render();
      });
    }

    // Color grade buttons
    overlayElement.querySelectorAll('.resolutionize-grade-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const grade = parseInt(btn.dataset.grade);
        currentSettings.colorGradeMode = (currentSettings.colorGradeMode === grade) ? 0 : grade;
        emitChange();
        render();
      });
    });

    // Intensity slider
    const slider = overlayElement.querySelector('#resolutionize-intensity');
    if (slider) {
      slider.addEventListener('input', (e) => {
        e.stopPropagation();
        const val = parseInt(e.target.value);
        currentSettings.intensity = val;
        const display = overlayElement.querySelector('#resolutionize-intensity-val');
        if (display) display.textContent = val + '%';

        // Update preset button highlights
        overlayElement.querySelectorAll('.resolutionize-preset-btn').forEach(btn => {
          btn.classList.toggle('active', parseInt(btn.dataset.preset) === val);
        });

        emitChange();
      });
    }

    // Preset buttons
    overlayElement.querySelectorAll('.resolutionize-preset-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = parseInt(btn.dataset.preset);
        currentSettings.intensity = val;
        emitChange();
        render();
      });
    });
  }

  function emitChange() {
    if (onSettingsChange) {
      onSettingsChange({ ...currentSettings });
    }
  }

  function setupDrag() {
    overlayElement.addEventListener('mousedown', (e) => {
      const handle = e.target.closest('#resolutionize-drag-handle');
      if (!handle || e.target.closest('button')) return;

      isDragging = true;
      const rect = overlayElement.getBoundingClientRect();
      dragOffset.x = e.clientX - rect.left;
      dragOffset.y = e.clientY - rect.top;

      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging || !overlayElement) return;

      const parent = overlayElement.parentElement;
      if (!parent) return;

      const parentRect = parent.getBoundingClientRect();
      let x = e.clientX - parentRect.left - dragOffset.x;
      let y = e.clientY - parentRect.top - dragOffset.y;

      // Clamp within parent
      const overlayRect = overlayElement.getBoundingClientRect();
      x = Math.max(0, Math.min(x, parentRect.width - overlayRect.width));
      y = Math.max(0, Math.min(y, parentRect.height - overlayRect.height));

      overlayElement.style.right = 'auto';
      overlayElement.style.left = x + 'px';
      overlayElement.style.top = y + 'px';
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
    });
  }

  function setupAutoHide() {
    function resetTimer() {
      overlayElement.classList.remove('resolutionize-hidden');
      clearTimeout(autoHideTimer);
      autoHideTimer = setTimeout(() => {
        if (!isDragging && overlayElement) {
          overlayElement.classList.add('resolutionize-hidden');
        }
      }, 4000);
    }

    overlayElement.addEventListener('mouseenter', () => {
      overlayElement.classList.remove('resolutionize-hidden');
      clearTimeout(autoHideTimer);
    });

    overlayElement.addEventListener('mouseleave', () => {
      resetTimer();
    });

    // Show on mouse move near video
    document.addEventListener('mousemove', (e) => {
      if (!overlayElement || !overlayElement.parentElement) return;
      const parentRect = overlayElement.parentElement.getBoundingClientRect();
      if (
        e.clientX >= parentRect.left && e.clientX <= parentRect.right &&
        e.clientY >= parentRect.top && e.clientY <= parentRect.bottom
      ) {
        resetTimer();
      }
    });

    resetTimer();
  }

  function updateSettings(newSettings) {
    currentSettings = { ...newSettings };
    render();
  }

  function showLowQualityBadge(show) {
    if (!overlayElement) return;
    const badge = overlayElement.querySelector('#resolutionize-low-quality-badge');
    if (badge) {
      badge.classList.toggle('visible', show);
    }
  }

  function destroy() {
    if (overlayElement && overlayElement.parentElement) {
      overlayElement.parentElement.removeChild(overlayElement);
    }
    overlayElement = null;
    clearTimeout(autoHideTimer);
    const style = document.getElementById('resolutionize-overlay-styles');
    if (style) style.remove();
  }

  return {
    create,
    updateSettings,
    showLowQualityBadge,
    destroy
  };
})();

window.ResolutionizeOverlay = ResolutionizeOverlay;
