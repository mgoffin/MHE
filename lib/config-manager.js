// config-manager.js
// Configuration migration, normalization, and validation

import { getConfig, saveConfig } from './storage-utils.js';

/**
 * Migrate old config format to new schema
 * @param {Array} raw - Raw configuration array
 * @returns {Array} Migrated configuration
 */
export function migrateConfig(raw) {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;

      // Category name – support old "data_type" as fallback
      let category = typeof item.category === "string" ? item.category : null;
      if (!category && typeof item.data_type === "string") {
        category = item.data_type;
      }
      if (!category) return null;

      // URLs (top-level, ungrouped)
      const urls = Array.isArray(item.urls)
        ? item.urls.filter((u) => typeof u === "string")
        : [];

      // Requires token flag
      const requiresToken =
        typeof item.requiresToken === "boolean" ? item.requiresToken : true;

      // Tab Groups: preserve if present, normalize lightly
      let tabGroups = [];
      if (Array.isArray(item.tabGroups)) {
        tabGroups = item.tabGroups
          .map((g) => {
            if (!g || typeof g !== "object") return null;
            const name = typeof g.name === "string" ? g.name : "";
            const gUrls = Array.isArray(g.urls)
              ? g.urls.filter((u) => typeof u === "string")
              : [];
            return { name, urls: gUrls };
          })
          .filter(Boolean);
      }

      // Layout: preserve if present
      let layout = null;
      if (Array.isArray(item.layout)) {
        layout = item.layout;
      }

      const migrated = { category, urls, requiresToken, tabGroups };
      if (layout) {
        migrated.layout = layout;
      }

      return migrated;
    })
    .filter((item) => item && typeof item.category === "string");
}

/**
 * Normalize config structure (ensure all required arrays exist)
 * @param {Array} configArray - Configuration array
 * @returns {Array} Normalized configuration
 */
export function normalizeConfig(configArray) {
  if (!Array.isArray(configArray)) {
    return [];
  }

  return configArray.map((cat) => {
    const copy = cat && typeof cat === "object" ? { ...cat } : {};

    // Ensure urls is always an array of strings
    if (!Array.isArray(copy.urls)) {
      copy.urls = [];
    }

    // Ensure tabGroups is always an array
    if (!Array.isArray(copy.tabGroups)) {
      copy.tabGroups = [];
    }

    // Ensure layout is an array; if missing, build a default
    if (!Array.isArray(copy.layout)) {
      const layout = [];

      // Default: all URLs first, then all Tab Groups
      copy.urls.forEach((_, urlIndex) => {
        layout.push({
          kind: "url",
          urlIndex
        });
      });

      copy.tabGroups.forEach((_, tabGroupIndex) => {
        layout.push({
          kind: "tabGroup",
          tabGroupIndex
        });
      });

      copy.layout = layout;
    }

    return copy;
  });
}

/**
 * Convert config to serializable format for storage
 * @param {Array} config - Configuration array
 * @returns {Array} Serializable configuration
 */
export function getSerializableConfig(config) {
  if (!Array.isArray(config)) return [];

  return config.map((item) => {
    const category = item.category || "";
    const urls = Array.isArray(item.urls) ? [...item.urls] : [];
    const requiresToken =
      typeof item.requiresToken === "boolean" ? item.requiresToken : true;

    const tabGroups = Array.isArray(item.tabGroups)
      ? item.tabGroups.map((g) => {
          if (!g || typeof g !== "object") return { name: "", urls: [] };
          const name = typeof g.name === "string" ? g.name : "";
          const gUrls = Array.isArray(g.urls) ? [...g.urls] : [];
          return { name, urls: gUrls };
        })
      : [];

    const layout = Array.isArray(item.layout)
      ? item.layout.map((entry) => ({ ...entry }))
      : undefined;

    const result = {
      category,
      urls,
      requiresToken,
      tabGroups
    };

    if (layout) {
      result.layout = layout;
    }

    return result;
  });
}

/**
 * Load default configuration from defaultConfig.json
 * @returns {Promise<Array>} Default configuration array (categories only)
 */
export async function loadDefaultConfig() {
  try {
    const url = chrome.runtime.getURL("defaultConfig.json");
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load defaultConfig.json: ${res.status}`);
    }
    const defaultConfig = await res.json();

    // Handle new structure (object with categories array) or legacy (array)
    let configArray;
    if (Array.isArray(defaultConfig)) {
      // Legacy format: array of categories
      configArray = defaultConfig;
    } else if (defaultConfig && Array.isArray(defaultConfig.categories)) {
      // New format: object with categories, settings, etc.
      configArray = defaultConfig.categories;

      // Also seed default settings if they exist
      if (defaultConfig.highlightSettings) {
        chrome.storage.local.set({
          highlightIocsEnabled: defaultConfig.highlightSettings.highlightIocsEnabled,
          highlightRegexMode: defaultConfig.highlightSettings.highlightRegexMode,
          iocHighlightColors: defaultConfig.highlightSettings.iocHighlightColors
        });
      }

      if (defaultConfig.generalSettings) {
        chrome.storage.local.set({
          rememberTabGroupName: defaultConfig.generalSettings.rememberTabGroupName,
          rememberLastCategory: defaultConfig.generalSettings.rememberLastCategory,
          rememberDontGroupTabs: defaultConfig.generalSettings.rememberDontGroupTabs
        });
      }
    } else {
      console.error("Invalid defaultConfig.json structure");
      return [];
    }

    return migrateConfig(configArray);
  } catch (e) {
    console.error("Error loading defaultConfig.json:", e);
    return [];
  }
}

/**
 * Ensure config exists in storage, seed from default if needed
 * @returns {Promise<Array>} Configuration array
 */
export async function ensureConfig() {
  let config = await getConfig();

  if (!config || config.length === 0) {
    console.log("No config found, seeding from defaultConfig.json");
    config = await loadDefaultConfig();
    if (config.length > 0) {
      await saveConfig(config);
    }
  } else {
    config = migrateConfig(config);
  }

  return normalizeConfig(config);
}

/**
 * Get category by name from config array
 * @param {Array} config - Configuration array
 * @param {string} categoryName - Category name to find
 * @returns {Object|null} Category object or null if not found
 *
 * NOTE: Currently unused. Commented out during cleanup (2024-12-02).
 * Kept for potential future API use.
 */
// export function getCategoryByName(config, categoryName) {
//   if (!Array.isArray(config)) return null;
//   return config.find(
//     (c) => c && typeof c.category === "string" && c.category === categoryName
//   ) || null;
// }

/**
 * Get category index by name from config array
 * @param {Array} config - Configuration array
 * @param {string} categoryName - Category name to find
 * @returns {number} Category index or -1 if not found
 */
export function getCategoryIndexByName(config, categoryName) {
  if (!Array.isArray(config)) return -1;
  return config.findIndex(
    (c) => c && typeof c.category === "string" && c.category === categoryName
  );
}
