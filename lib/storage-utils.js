// storage-utils.js
// Chrome storage helper utilities with error handling

export const STORAGE_KEY = "huntConfig";
export const SETTINGS_KEY = "huntSettings";

/**
 * Get data from chrome.storage.sync with error handling
 * @param {string|string[]} keys - Storage key(s) to retrieve
 * @returns {Promise<Object>} Storage data
 */
export function getStorage(keys) {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.get(keys, (result) => {
      if (chrome.runtime.lastError) {
        console.error("Error reading from storage:", chrome.runtime.lastError);
        reject(chrome.runtime.lastError);
      } else {
        resolve(result);
      }
    });
  });
}

/**
 * Set data in chrome.storage.sync with error handling
 * @param {Object} data - Data to store
 * @returns {Promise<void>}
 */
export function setStorage(data) {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.set(data, () => {
      if (chrome.runtime.lastError) {
        console.error("Error writing to storage:", chrome.runtime.lastError);
        reject(chrome.runtime.lastError);
      } else {
        resolve();
      }
    });
  });
}

/**
 * Get config from storage with fallback to default config
 * @returns {Promise<Array>} Configuration array
 */
export async function getConfig() {
  try {
    const result = await getStorage([STORAGE_KEY]);
    if (Array.isArray(result[STORAGE_KEY]) && result[STORAGE_KEY].length > 0) {
      return result[STORAGE_KEY];
    }
    return null; // Indicates need to load default
  } catch (error) {
    console.error("Error getting config:", error);
    return [];
  }
}

/**
 * Save config to storage
 * @param {Array} config - Configuration array to save
 * @returns {Promise<void>}
 */
export async function saveConfig(config) {
  return setStorage({ [STORAGE_KEY]: config });
}

/**
 * Get settings from storage
 * @returns {Promise<Object>} Settings object
 */
export async function getSettings() {
  try {
    const result = await getStorage([SETTINGS_KEY]);
    return result[SETTINGS_KEY] || {};
  } catch (error) {
    console.error("Error getting settings:", error);
    return {};
  }
}

/**
 * Save settings to storage
 * @param {Object} settings - Settings object to save
 * @returns {Promise<void>}
 */
export async function saveSettings(settings) {
  return setStorage({ [SETTINGS_KEY]: settings });
}

/**
 * Update settings partially (merge with existing)
 * @param {Object} partialSettings - Partial settings to merge
 * @returns {Promise<void>}
 */
export async function updateSettings(partialSettings) {
  const existing = await getSettings();
  const merged = { ...existing, ...partialSettings };
  return saveSettings(merged);
}

/**
 * Ensure settings have required default values
 * @returns {Promise<Object>} Settings object with defaults applied
 */
export async function ensureSettingsDefaults() {
  const settings = await getSettings();
  let updated = false;

  // Ensure disabledHighlightDomains exists
  if (!Array.isArray(settings.disabledHighlightDomains)) {
    settings.disabledHighlightDomains = [
      "chrome://*",
      "chrome-extension://*",
      "localhost",
      "127.0.0.1",
      "file://*"
    ];
    updated = true;
  }

  // Ensure debugLoggingEnabled exists
  if (typeof settings.debugLoggingEnabled !== 'boolean') {
    settings.debugLoggingEnabled = false;
    updated = true;
  }

  // Ensure darkModeEnabled exists
  if (typeof settings.darkModeEnabled !== 'boolean') {
    settings.darkModeEnabled = false;
    updated = true;
  }

  // Ensure customIocPatterns exists with default patterns
  if (!Array.isArray(settings.customIocPatterns)) {
    settings.customIocPatterns = await getDefaultIocPatterns();
    settings.iocPatternsInitialized = true; // Mark as initialized
    updated = true;
  } else if (!settings.iocPatternsInitialized) {
    // Only merge default patterns on first initialization
    // This prevents re-adding patterns that users have renamed or deleted
    const defaultPatterns = await getDefaultIocPatterns();
    const existingNames = new Set(settings.customIocPatterns.map(p => p.name.toLowerCase()));

    const missingPatterns = defaultPatterns.filter(dp =>
      !existingNames.has(dp.name.toLowerCase())
    );

    if (missingPatterns.length > 0) {
      settings.customIocPatterns = [...missingPatterns, ...settings.customIocPatterns];
      updated = true;
    }

    settings.iocPatternsInitialized = true; // Mark as initialized
    updated = true;
  }

  // Always update colors for patterns that match default pattern names
  // This ensures users get the new default colors when we update them
  if (Array.isArray(settings.customIocPatterns)) {
    const defaultPatterns = await getDefaultIocPatterns();
    const defaultPatternMap = new Map(
      defaultPatterns.map(dp => [dp.name.toLowerCase(), dp])
    );

    let colorsUpdated = false;
    settings.customIocPatterns = settings.customIocPatterns.map(pattern => {
      const defaultPattern = defaultPatternMap.get(pattern.name.toLowerCase());

      // If this is a default pattern and doesn't have a color, or has the old generic color
      if (defaultPattern && (!pattern.color || pattern.color === '#cfe8ff' || pattern.color === '#e6ccff' || pattern.color === '#fff3b0')) {
        colorsUpdated = true;
        return {
          ...pattern,
          color: defaultPattern.color
        };
      }

      // If pattern has no color at all, use default gray
      if (!pattern.color) {
        colorsUpdated = true;
        return {
          ...pattern,
          color: '#e0e0e0'
        };
      }

      return pattern;
    });

    if (colorsUpdated) {
      updated = true;
    }
  }

  // Remove deprecated settings
  if ('highlightRegexMode' in settings) {
    delete settings.highlightRegexMode;
    updated = true;
  }

  if ('iocHighlightColors' in settings) {
    delete settings.iocHighlightColors;
    updated = true;
  }

  // Save if we added defaults
  if (updated) {
    await saveSettings(settings);
  }

  return settings;
}

/**
 * Get default IOC patterns from defaultConfig.json
 * @returns {Promise<Array>} Default IOC patterns
 */
async function getDefaultIocPatterns() {
  try {
    const response = await fetch(chrome.runtime.getURL('defaultConfig.json'));
    const defaultConfig = await response.json();
    return defaultConfig.highlightSettings?.customIocPatterns || [];
  } catch (error) {
    console.error('Error loading default IOC patterns:', error);
    return [];
  }
}
