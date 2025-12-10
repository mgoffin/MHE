// debug-logger.js
// Centralized debug logging utility

let debugEnabled = false;

/**
 * Set debug logging state
 * @param {boolean} enabled - Whether debug logging is enabled
 */
export function setDebugEnabled(enabled) {
  debugEnabled = enabled;
}

/**
 * Get current debug logging state
 * @returns {boolean} Whether debug logging is enabled
 */
export function isDebugEnabled() {
  return debugEnabled;
}

/**
 * Debug log - only logs if debug mode is enabled
 * @param {...any} args - Arguments to log
 */
export function debugLog(...args) {
  if (debugEnabled) {
    console.log(...args);
  }
}

/**
 * Debug warn - only logs if debug mode is enabled
 * @param {...any} args - Arguments to log
 */
export function debugWarn(...args) {
  if (debugEnabled) {
    console.warn(...args);
  }
}

/**
 * Debug error - ALWAYS logs (errors should always be visible)
 * @param {...any} args - Arguments to log
 */
export function debugError(...args) {
  console.error(...args);
}

/**
 * Initialize debug logging from settings
 * @param {Object} settings - Settings object containing debugLoggingEnabled
 */
export async function initDebugLogging(settings) {
  const enabled = settings?.debugLoggingEnabled === true;
  setDebugEnabled(enabled);
  if (enabled) {
    console.log('[Debug] Debug logging enabled');
  }
}
