// ============================================================
// Resolutionize — Background Service Worker
// Handles keyboard shortcuts and forwards to content scripts
// ============================================================

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;

  const actionMap = {
    'toggle-enhancement': 'toggle',
    'cycle-color-grade': 'cycleColorGrade',
    'intensity-up': 'intensityUp',
    'intensity-down': 'intensityDown'
  };

  const action = actionMap[command];
  if (!action) return;

  try {
    await chrome.tabs.sendMessage(tab.id, { action });
  } catch (e) {
    // Content script not yet injected — inject it first
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['scripts/shaders.js', 'scripts/overlay.js', 'scripts/content.js']
      });
      // Retry message
      setTimeout(() => {
        chrome.tabs.sendMessage(tab.id, { action }).catch(() => {});
      }, 500);
    } catch (err) {
      console.warn('[Resolutionize] Could not inject scripts:', err);
    }
  }
});

// Handle extension icon click when popup is not available
chrome.action.onClicked.addListener(async (tab) => {
  // Popup handles this — this is a fallback
});

console.log('[Resolutionize] Background service worker started');
