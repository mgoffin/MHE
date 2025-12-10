// options-init.js
// Initialization wrapper for options page (loads ES6 modules dynamically)

(async function() {
  try {
    // Load debug logger first
    const { debugLog } = await import('../lib/debug-logger.js');

    debugLog("[MH options] Loading modules...");

    // Import tabs module for tab navigation
    const tabsModule = await import('./tabs.js');

    // Import the main options module
    const optionsModule = await import('./options.js');

    // Call init when DOM is ready
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        debugLog("[MH options] DOM loaded, initializing tabs and options...");
        tabsModule.initializeTabs(); // Initialize tabs first
        optionsModule.init();
      });
    } else {
      // DOM already loaded
      debugLog("[MH options] DOM already loaded, initializing tabs and options...");
      tabsModule.initializeTabs(); // Initialize tabs first
      await optionsModule.init();
    }

    debugLog("[MH options] All modules loaded successfully!");
  } catch (error) {
    console.error("[MH options] Failed to load modules:", error);

    // Show user-friendly error in the UI
    const container = document.getElementById("data-types-container");
    if (container) {
      container.innerHTML = `
        <div style="padding: 20px; background: #fee; border: 2px solid #f44; border-radius: 8px; margin: 20px;">
          <h2 style="color: #c00; margin-top: 0;">⚠️ Options Page Failed to Load</h2>
          <p><strong>Error:</strong> ${error.message}</p>
          <p style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #faa;">
            <strong>Troubleshooting steps:</strong>
          </p>
          <ol style="margin: 8px 0; padding-left: 20px;">
            <li>Open the browser console (F12) to see detailed errors</li>
            <li>Try reloading the extension from <code>chrome://extensions/</code></li>
            <li>Check that all extension files are present</li>
            <li>If problem persists, restore from backup/ folder</li>
          </ol>
          <p style="margin-top: 16px; font-size: 12px; color: #666;">
            Full error: <code>${error.stack || error.toString()}</code>
          </p>
        </div>
      `;
    }
  }
})();
