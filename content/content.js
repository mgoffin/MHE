// content.js
// Main content script - IOC highlighting coordination

(async function() {
  try {
    // Dynamic imports using chrome.runtime.getURL for proper resolution
    const highlighterUrl = chrome.runtime.getURL('content/highlighter.js');
    const storageUtilsUrl = chrome.runtime.getURL('lib/storage-utils.js');
    const domainUtilsUrl = chrome.runtime.getURL('lib/domain-utils.js');
    const debugLoggerUrl = chrome.runtime.getURL('lib/debug-logger.js');

    const { setCustomPatterns, highlightAll, removeAllHighlights, createObserver } = await import(highlighterUrl);
    const { getSettings } = await import(storageUtilsUrl);
    const { isDomainDisabled } = await import(domainUtilsUrl);
    const { debugLog, debugWarn, initDebugLogging } = await import(debugLoggerUrl);

    debugLog("[MH content] Modules loaded successfully");

  const SETTINGS_KEY = "huntSettings";

  let highlightEnabled = true;
  let observer = null;

  /**
   * Apply settings to highlighting system
   * @param {Object} raw - Settings object
   */
  function applySettings(raw) {
    const s = raw && typeof raw === "object" ? raw : {};

    highlightEnabled =
      typeof s.highlightIocsEnabled === "boolean" ? s.highlightIocsEnabled : true;

    // Get custom IOC patterns (with fallback to empty array)
    const patterns = Array.isArray(s.customIocPatterns) ? s.customIocPatterns : [];
    setCustomPatterns(patterns);

    debugLog("[MH content] Settings applied:", {
      highlightEnabled,
      customPatternsCount: patterns.length
    });

    if (highlightEnabled) {
      enableHighlighting(true);
    } else {
      disableHighlighting();
    }
  }

  /**
   * Load settings and initialize highlighting
   */
  async function loadSettingsAndInit() {
    debugLog("[MH content] loadSettingsAndInit called");
    try {
      const settings = await getSettings();

      // Initialize debug logging first
      await initDebugLogging(settings);

      debugLog("[MH content] Settings loaded:", settings);

      // Check if current domain is disabled
      const disabledDomains = settings.disabledHighlightDomains || [];
      const currentUrl = window.location.href;

      debugLog("[MH content] Domain check:", {
        currentUrl: currentUrl,
        disabledDomains: disabledDomains,
        isDomainDisabled: isDomainDisabled(currentUrl, disabledDomains)
      });

      if (isDomainDisabled(currentUrl, disabledDomains)) {
        debugLog("[MH content] Domain is disabled, skipping IOC highlighting");
        // Force highlighting off for this domain
        highlightEnabled = false;
        disableHighlighting();
        return;
      }

      applySettings(settings);
    } catch (error) {
      debugWarn("[MH content] Error loading settings:", error.message);
      console.error("[MH content] Full error:", error);
      applySettings({});
    }
  }

  /**
   * Enable highlighting on the page
   * @param {boolean} forceFull - Whether to do a full re-highlight
   */
  function enableHighlighting(forceFull = false) {
    debugLog("[MH content] Enabling highlighting (forceFull =", forceFull, ")");
    highlightAll(forceFull);

    if (!observer) {
      observer = createObserver();
    }
  }

  /**
   * Disable highlighting on the page
   */
  function disableHighlighting() {
    debugLog("[MH content] Disabling highlighting");

    if (observer) {
      observer.disconnect();
      observer = null;
      debugLog("[MH content] MutationObserver stopped");
    }

    removeAllHighlights();
  }

  // -------- Event Listeners --------

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== "sync") return;
    if (!changes[SETTINGS_KEY]) return;
    const newVal = changes[SETTINGS_KEY].newValue;
    debugLog("[MH content] Settings changed:", newVal);

    // Check if domain is now disabled
    const disabledDomains = (newVal && newVal.disabledHighlightDomains) || [];
    const currentUrl = window.location.href;

    if (isDomainDisabled(currentUrl, disabledDomains)) {
      debugLog("[MH content] Domain is now disabled, removing highlights");
      highlightEnabled = false;
      disableHighlighting();
      return;
    }

    applySettings(newVal);
  });

  chrome.runtime.onMessage.addListener(async (msg, sender, sendResponse) => {
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "mh-force-rehighlight") {
      // Check if domain is disabled
      const settings = await getSettings();
      const disabledDomains = settings.disabledHighlightDomains || [];
      const currentUrl = window.location.href;

      if (isDomainDisabled(currentUrl, disabledDomains)) {
        debugLog("[MH content] Domain is disabled, skipping rehighlight");
        disableHighlighting();
        sendResponse && sendResponse({ ok: false, reason: "domain-disabled" });
        return;
      }

      if (highlightEnabled) {
        enableHighlighting(true);
      }
      sendResponse && sendResponse({ ok: true });
    }
  });

  // -------- Bootstrap --------

  (function bootstrap() {
    debugLog("[MH content] Bootstrap starting, document.readyState:", document.readyState);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", loadSettingsAndInit);
    } else {
      loadSettingsAndInit();
    }
  })();

  } catch (error) {
    console.error("[MH content] Failed to load modules:", error);
    // Silently fail - extension will not highlight on this page
  }
})(); // Close the async IIFE

