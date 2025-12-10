// options.js
// Main options page initialization and coordination

import { debugLog, debugWarn } from '../lib/debug-logger.js';
import { ensureConfig, normalizeConfig } from '../lib/config-manager.js';
import { saveConfig, ensureSettingsDefaults } from '../lib/storage-utils.js';
import { loadAndApplyGeneralSettings, loadAndApplyHighlightSettings } from './settings-manager.js';
import { downloadConfigAsFile, importConfigFromFile, resetToDefaults } from './import-export.js';
import { renderAllCategories } from './category-renderer.js';
import { setupCategoryEvents } from './category-events.js';
import { setupDragAndDrop } from './drag-drop.js';
import { setupBulkAdd, refreshBulkAddCategories } from './bulk-add.js';
import { setupDisabledDomainsEvents } from './disabled-domains-manager.js';
import { setupCustomPatternsEvents } from './custom-patterns-manager.js';

let currentConfig = [];
let autoSaveTimeout = null;

/**
 * Schedule an auto-save after a delay
 */
export function scheduleAutoSave() {
  if (autoSaveTimeout) {
    clearTimeout(autoSaveTimeout);
  }
  autoSaveTimeout = setTimeout(async () => {
    await doAutoSave();
  }, 400);
}

/**
 * Execute auto-save
 */
async function doAutoSave() {
  if (!Array.isArray(currentConfig)) currentConfig = [];

  try {
    await saveConfig(currentConfig);
    debugLog("Config auto-saved.");
  } catch (error) {
    console.error("Error saving config:", error);
  }
}

/**
 * Render configuration UI
 */
function renderConfigToUI() {
  const container = document.getElementById("data-types-container");
  if (!container) return;

  renderAllCategories(currentConfig, container);

  // Refresh bulk add category checkboxes if panel is open
  refreshBulkAddCategories(currentConfig);
}

/**
 * Get current config (for event handlers)
 */
export function getCurrentConfig() {
  return currentConfig;
}

/**
 * Set current config (for event handlers)
 */
export function setCurrentConfig(config) {
  currentConfig = config;
}

/**
 * Load configuration and initialize UI
 */
async function loadConfigAndInit() {
  try {
    currentConfig = await ensureConfig();
    currentConfig = normalizeConfig(currentConfig);
    renderConfigToUI();
  } catch (error) {
    console.error("Error loading config:", error);
    currentConfig = [];
    renderConfigToUI();
  }
}

/**
 * Initialize all settings and event handlers
 */
export async function init() {
  debugLog("[MH options] Initializing options page...");

  // Load configuration
  await loadConfigAndInit();

  // Ensure settings have default values (migration)
  await ensureSettingsDefaults();

  // Load settings
  await loadAndApplyGeneralSettings();
  await loadAndApplyHighlightSettings();

  // Set up category event handlers
  const categoriesContainer = document.getElementById("data-types-container");
  if (categoriesContainer) {
    setupCategoryEvents(
      categoriesContainer,
      getCurrentConfig,
      setCurrentConfig,
      renderConfigToUI
    );

    // Set up drag and drop
    setupDragAndDrop(
      categoriesContainer,
      getCurrentConfig,
      renderConfigToUI
    );

    // Set up bulk add functionality
    setupBulkAdd(
      getCurrentConfig,
      setCurrentConfig,
      renderConfigToUI,
      scheduleAutoSave
    );

    // Set up disabled domains manager
    setupDisabledDomainsEvents();

    // Set up custom patterns manager
    setupCustomPatternsEvents();
  }

  // Wire export/import buttons (file-based only)
  const exportBtn = document.getElementById("export-btn");
  const importBtn = document.getElementById("import-btn");
  const resetDefaultsBtn = document.getElementById("reset-defaults-btn");
  const importFileInput = document.getElementById("import-file-input");

  if (exportBtn) {
    exportBtn.addEventListener("click", async () => {
      await downloadConfigAsFile();
    });
  }

  if (importBtn && importFileInput) {
    importBtn.addEventListener("click", () => {
      importFileInput.click();
    });

    importFileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const result = await importConfigFromFile(file);
        currentConfig = result.categories || result; // Handle both new and old formats
        currentConfig = normalizeConfig(currentConfig);
        renderConfigToUI();

        // Reload settings UI if settings were imported
        if (result.settings) {
          await loadAndApplyGeneralSettings();
          await loadAndApplyHighlightSettings();
        }

        alert("Configuration imported from file successfully!");
        importFileInput.value = ""; // Reset file input
      } catch (error) {
        alert(error.message);
        importFileInput.value = "";
      }
    });
  }

  if (resetDefaultsBtn) {
    resetDefaultsBtn.addEventListener("click", async () => {
      if (!confirm("Reset to default configuration? This will overwrite your current settings.")) {
        return;
      }
      try {
        currentConfig = await resetToDefaults();
        currentConfig = normalizeConfig(currentConfig);
        renderConfigToUI();
        alert("Configuration reset to defaults!");
      } catch (error) {
        alert(error.message);
      }
    });
  }

  // Add Category button
  const addCategoryBtn = document.getElementById("add-data-type-btn");
  if (addCategoryBtn) {
    addCategoryBtn.addEventListener("click", () => {
      const newCatIndex = currentConfig.length;
      currentConfig.push({
        category: "New Category",
        urls: [],
        tabGroups: [],
        layout: [],
        requiresToken: true
      });
      renderConfigToUI();
      scheduleAutoSave();

      // Auto-focus new category name input
      setTimeout(() => {
        const card = document.querySelector(`.data-type-card[data-category-index="${newCatIndex}"]`);
        if (!card) return;
        const nameInput = card.querySelector(".data-type-name-input");

        if (nameInput instanceof HTMLInputElement) {
          nameInput.dataset.originalValue = nameInput.value;
          nameInput.readOnly = false;
          nameInput.focus();
          nameInput.select(); // Select all "New Category" so user can start typing
        }
      }, 0);
    });
  }

  // Save All Changes button
  const saveConfigBtn = document.getElementById("save-config-btn");
  if (saveConfigBtn) {
    saveConfigBtn.addEventListener("click", async () => {
      await doAutoSave();
      alert("All changes saved!");
    });
  }

  // Expand All / Collapse All buttons
  const expandAllBtn = document.getElementById("expand-all-categories");
  const collapseAllBtn = document.getElementById("collapse-all-categories");

  if (expandAllBtn) {
    expandAllBtn.addEventListener("click", () => {
      const allBodies = categoriesContainer.querySelectorAll(".category-body");
      const allToggles = categoriesContainer.querySelectorAll(".category-toggle");
      allBodies.forEach(body => body.classList.remove("collapsed"));
      allToggles.forEach(toggle => toggle.classList.remove("collapsed"));
    });
  }

  if (collapseAllBtn) {
    collapseAllBtn.addEventListener("click", () => {
      const allBodies = categoriesContainer.querySelectorAll(".category-body");
      const allToggles = categoriesContainer.querySelectorAll(".category-toggle");
      allBodies.forEach(body => body.classList.add("collapsed"));
      allToggles.forEach(toggle => toggle.classList.add("collapsed"));
    });
  }

  debugLog("[MH options] Initialization complete!");
}
