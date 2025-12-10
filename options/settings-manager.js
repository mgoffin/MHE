// settings-manager.js
// General and highlight settings management for options page

import { getSettings, updateSettings } from '../lib/storage-utils.js';
import { debugLog } from '../lib/debug-logger.js';

/**
 * Load and apply general settings to UI
 */
export async function loadAndApplyGeneralSettings() {
  const settings = await getSettings();

  const rememberCheckbox = document.getElementById("remember-tabgroup-checkbox");
  if (rememberCheckbox) {
    rememberCheckbox.checked = !!settings.rememberTabGroupName;

    rememberCheckbox.addEventListener("change", async () => {
      await updateSettings({ rememberTabGroupName: rememberCheckbox.checked });
      debugLog("[MH options] Remember tab group saved:", rememberCheckbox.checked);
    });
  }

  const rememberCategoryCheckbox = document.getElementById("remember-category-checkbox");
  if (rememberCategoryCheckbox) {
    rememberCategoryCheckbox.checked = !!settings.rememberLastCategory;

    rememberCategoryCheckbox.addEventListener("change", async () => {
      await updateSettings({ rememberLastCategory: rememberCategoryCheckbox.checked });
      console.log("[MH options] Remember last category saved:", rememberCategoryCheckbox.checked);
    });
  }

  const rememberDontGroupCheckbox = document.getElementById("remember-dontgroup-checkbox");
  if (rememberDontGroupCheckbox) {
    rememberDontGroupCheckbox.checked = !!settings.rememberDontGroupTabs;

    rememberDontGroupCheckbox.addEventListener("change", async () => {
      await updateSettings({ rememberDontGroupTabs: rememberDontGroupCheckbox.checked });
      console.log("[MH options] Remember don't group tabs saved:", rememberDontGroupCheckbox.checked);
    });
  }

  const debugModeCheckbox = document.getElementById("debug-mode-checkbox");
  if (debugModeCheckbox) {
    debugModeCheckbox.checked = !!settings.debugLoggingEnabled;

    debugModeCheckbox.addEventListener("change", async () => {
      await updateSettings({ debugLoggingEnabled: debugModeCheckbox.checked });
      console.log("[MH options] Debug logging saved:", debugModeCheckbox.checked);
      // Show message to user
      if (debugModeCheckbox.checked) {
        alert("Debug logging enabled. Reload pages to see debug logs in the console.");
      } else {
        alert("Debug mode disabled. Reload pages to stop seeing debug logs.");
      }
    });
  }

  const darkModeCheckbox = document.getElementById("dark-mode-checkbox");
  if (darkModeCheckbox) {
    darkModeCheckbox.checked = !!settings.darkModeEnabled;

    // Apply dark mode on load
    if (settings.darkModeEnabled) {
      document.body.classList.add('dark-mode');
    }

    darkModeCheckbox.addEventListener("change", async () => {
      await updateSettings({ darkModeEnabled: darkModeCheckbox.checked });
      console.log("[MH options] Dark mode saved:", darkModeCheckbox.checked);

      // Toggle dark mode class
      if (darkModeCheckbox.checked) {
        document.body.classList.add('dark-mode');
      } else {
        document.body.classList.remove('dark-mode');
      }
    });
  }
}

/**
 * Load and apply highlight settings to UI
 */
export async function loadAndApplyHighlightSettings() {
  const settings = await getSettings();

  const autoHighlightCheckbox = document.getElementById("auto-highlight-checkbox");

  // Load auto-highlight checkbox value
  if (autoHighlightCheckbox) {
    autoHighlightCheckbox.checked =
      typeof settings.highlightIocsEnabled === "boolean"
        ? settings.highlightIocsEnabled
        : true;

    // Wire event
    autoHighlightCheckbox.addEventListener("change", async () => {
      await updateSettings({ highlightIocsEnabled: autoHighlightCheckbox.checked });
      console.log("[MH options] Auto highlight saved:", autoHighlightCheckbox.checked);
    });
  }
}
