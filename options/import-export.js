// import-export.js
// Configuration import/export functionality (file-based only)

import { debugLog } from '../lib/debug-logger.js';
import { ensureConfig, migrateConfig, getSerializableConfig } from '../lib/config-manager.js';
import { saveConfig, getSettings, updateSettings } from '../lib/storage-utils.js';

/**
 * Download configuration AND settings as a JSON file
 */
export async function downloadConfigAsFile() {
  const config = await ensureConfig();
  const settings = await getSettings();

  const exportData = {
    categories: getSerializableConfig(config),
    settings: settings
  };

  const json = JSON.stringify(exportData, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `multi-hunt-config-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Handle file upload for config import
 * @param {File} file - File to import
 * @returns {Promise<Object>} Object with categories and settings
 */
export async function importConfigFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const text = e.target.result;
        const parsed = JSON.parse(text);

        let categories, settings;

        // Check if it's new format (with categories + settings) or old format (just array)
        if (Array.isArray(parsed)) {
          // Old format - just categories
          categories = parsed;
          settings = null;
        } else if (parsed && typeof parsed === 'object') {
          // New format - has categories and settings
          categories = parsed.categories || [];
          settings = parsed.settings || null;
        } else {
          throw new Error("Invalid config format");
        }

        if (!Array.isArray(categories)) {
          throw new Error("Categories must be an array.");
        }

        const migrated = migrateConfig(categories);
        await saveConfig(migrated);

        // Import settings if present
        if (settings && typeof settings === 'object') {
          await updateSettings(settings);
          debugLog("[MH import] Settings imported:", settings);
        }

        resolve({ categories: migrated, settings });
      } catch (error) {
        reject(new Error(`Import failed: ${error.message}`));
      }
    };
    reader.onerror = () => reject(new Error("File read error"));
    reader.readAsText(file);
  });
}

/**
 * Reset configuration to defaults
 * @returns {Promise<Array>} Default configuration
 */
export async function resetToDefaults() {
  try {
    const url = chrome.runtime.getURL("defaultConfig.json");
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load defaultConfig.json: ${res.status}`);
    }
    const defaultConfig = await res.json();
    const migrated = migrateConfig(defaultConfig);
    await saveConfig(migrated);
    return migrated;
  } catch (e) {
    throw new Error(`Reset failed: ${e.message}`);
  }
}

