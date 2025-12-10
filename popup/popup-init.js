// popup-init.js
// Initialization wrapper for popup (loads ES6 modules dynamically)

(async function() {
  try {
    const { populateCategories, updateUrlCount, initTabGroupInput, runHunt } =
      await import('./popup-controller.js');
    const { getSettings, updateSettings } =
      await import('../lib/storage-utils.js');
    const { isDomainDisabled, extractHostname, matchesDomainPattern } =
      await import('../lib/domain-utils.js');
    const { debugLog, debugWarn, initDebugLogging } =
      await import('../lib/debug-logger.js');

    // Initialize debug logging
    const settings = await getSettings();
    await initDebugLogging(settings);

    // Apply dark mode if enabled
    if (settings.darkModeEnabled) {
      document.body.classList.add('dark-mode');
    }

    // DOM elements
    const categorySelect = document.getElementById("category-select");
    const valueInput = document.getElementById("value-input");
    const tabGroupInput = document.getElementById("tab-group-input");
    const noGroupCheckbox = document.getElementById("no-group-checkbox");
    const huntBtn = document.getElementById("hunt-btn");
    const optionsBtn = document.getElementById("options-btn");
    const noCategoriesHint = document.getElementById("no-categories-hint");
    const urlCountSpan = document.getElementById("url-count");

    /**
     * Set highlight toggle UI state
     */
    function setHighlightToggleUI(enabled) {
      const btn = document.getElementById("highlight-toggle");
      if (!btn) {
        console.warn("[MH popup] highlight-toggle button not found");
        return;
      }

      btn.classList.remove("icon-on", "icon-off");

      if (enabled) {
        btn.classList.add("icon-on");
        btn.title = "IOC highlighting is ON (click to disable)";
      } else {
        btn.classList.add("icon-off");
        btn.title = "IOC highlighting is OFF (click to enable)";
      }
    }

    /**
     * Set domain toggle UI state
     * @param {boolean} domainEnabled - Whether domain is enabled (not in disabled list)
     * @param {string} domain - The current domain
     */
    function setDomainToggleUI(domainEnabled, domain) {
      const domainToggleBtn = document.getElementById("domain-toggle");
      const highlightToggleBtn = document.getElementById("highlight-toggle");

      if (!domainToggleBtn) {
        console.warn("[MH popup] domain-toggle button not found");
        return;
      }

      domainToggleBtn.classList.remove("icon-enabled", "icon-disabled");

      if (domainEnabled) {
        domainToggleBtn.classList.add("icon-enabled");
        domainToggleBtn.textContent = "✓";
        domainToggleBtn.title = `IOC highlighting enabled for ${domain} (click to disable)`;

        // Enable highlight toggle
        if (highlightToggleBtn) {
          highlightToggleBtn.disabled = false;
          highlightToggleBtn.style.opacity = "1";
          highlightToggleBtn.style.cursor = "pointer";
        }
      } else {
        domainToggleBtn.classList.add("icon-disabled");
        domainToggleBtn.textContent = "✗";
        domainToggleBtn.title = `IOC highlighting disabled for ${domain} (click to enable)`;

        // Disable highlight toggle
        if (highlightToggleBtn) {
          highlightToggleBtn.disabled = true;
          highlightToggleBtn.style.opacity = "0.5";
          highlightToggleBtn.style.cursor = "not-allowed";
        }
      }
    }

    /**
     * Initialize highlight toggle button
     */
    async function initHighlightToggle() {
      const btn = document.getElementById("highlight-toggle");
      if (!btn) {
        console.warn("[MH popup] initHighlightToggle: #highlight-toggle not found");
        return;
      }

      // Load current state from settings
      const settings = await getSettings();
      let enabled =
        typeof settings.highlightIocsEnabled === "boolean"
          ? settings.highlightIocsEnabled
          : true;

      setHighlightToggleUI(enabled);

      // Wire click handler
      btn.addEventListener("click", async () => {
        // Check if domain is disabled
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = tabs && tabs[0];
        if (!tab || !tab.url) return;

        const settings = await getSettings();
        const disabledDomains = settings.disabledHighlightDomains || [];

        if (isDomainDisabled(tab.url, disabledDomains)) {
          console.log("[MH popup] Cannot toggle highlighting - domain is disabled");
          return; // Prevent toggle when domain is disabled
        }

        enabled = !enabled;
        setHighlightToggleUI(enabled);

        await updateSettings({ highlightIocsEnabled: enabled });
        console.log("[MH popup] highlightIocsEnabled saved:", enabled);

        // Tell the active tab's content script to re-highlight
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const tab = tabs && tabs[0];
          if (!tab || tab.id == null) return;

          chrome.tabs.sendMessage(
            tab.id,
            { type: "mh-force-rehighlight" },
            () => {
              // ignore errors from tabs without the content script
            }
          );
        });
      });
    }

    /**
     * Initialize domain toggle button
     */
    async function initDomainToggle() {
      const btn = document.getElementById("domain-toggle");
      if (!btn) {
        console.warn("[MH popup] initDomainToggle: #domain-toggle not found");
        return;
      }

      // Get current tab
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs && tabs[0];

      if (!tab || !tab.url) {
        console.warn("[MH popup] No active tab found");
        btn.disabled = true;
        btn.title = "No active tab";
        return;
      }

      // Check if domain is disabled
      const settings = await getSettings();
      const disabledDomains = settings.disabledHighlightDomains || [];
      const domainDisabled = isDomainDisabled(tab.url, disabledDomains);
      const domain = extractHostname(tab.url);

      console.log("[MH popup] Domain toggle init:", {
        url: tab.url,
        domain: domain,
        disabledDomains: disabledDomains,
        domainDisabled: domainDisabled
      });

      // Set initial UI state
      setDomainToggleUI(!domainDisabled, domain);

      // Wire click handler
      btn.addEventListener("click", async () => {
        const settings = await getSettings();
        let disabledDomains = settings.disabledHighlightDomains || [];
        const currentlyDisabled = isDomainDisabled(tab.url, disabledDomains);
        const domain = extractHostname(tab.url);

        if (currentlyDisabled) {
          // Find and remove the matching pattern (could be exact or wildcard)
          // Remove all patterns that match this domain
          disabledDomains = disabledDomains.filter(pattern => {
            return !matchesDomainPattern(domain, pattern);
          });
          console.log("[MH popup] Enabled domain:", domain, "- Removed matching patterns");
        } else {
          // Add domain to disabled list (exact match only when clicking from popup)
          if (!disabledDomains.includes(domain)) {
            disabledDomains.push(domain);
          }
          console.log("[MH popup] Disabled domain:", domain);
        }

        // Save updated list
        await updateSettings({ disabledHighlightDomains: disabledDomains });

        // Update UI - flip the state
        setDomainToggleUI(currentlyDisabled, domain);

        // Force re-highlight on the current tab
        chrome.tabs.sendMessage(
          tab.id,
          { type: "mh-force-rehighlight" },
          () => {
            // ignore errors from tabs without the content script
          }
        );
      });
    }

    /**
     * Initialize IOC sidebar button
     */
    async function initSidebarButton() {
      const btn = document.getElementById("sidebar-toggle");
      const badge = document.getElementById("ioc-count-badge");

      if (!btn || !badge) {
        console.warn("[MH popup] Sidebar button or badge not found");
        return;
      }

      // Request IOC count from background script
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || tab.id == null) {
          btn.disabled = true;
          badge.textContent = '0';
          return;
        }

        // Get IOC data for current tab
        chrome.runtime.sendMessage(
          { type: 'getIocs', tabId: tab.id },
          (response) => {
            if (chrome.runtime.lastError) {
              console.warn("[MH popup] Could not get IOCs:", chrome.runtime.lastError);
              btn.disabled = true;
              badge.textContent = '0';
              return;
            }

            const count = response?.count || 0;
            badge.textContent = count.toString();
            btn.disabled = count === 0;

            if (count > 0) {
              btn.title = `Open IOC Sidebar (${count} IOC${count !== 1 ? 's' : ''} found)`;
            } else {
              btn.title = 'No IOCs found on this page';
            }
          }
        );
      });

      // Wire click handler to open side panel
      btn.addEventListener("click", async () => {
        try {
          // Get the current window ID
          const window = await chrome.windows.getCurrent();

          // Open the side panel
          await chrome.sidePanel.open({ windowId: window.id });

          console.log("[MH popup] Side panel opened");
        } catch (error) {
          console.error("[MH popup] Error opening side panel:", error);
          alert("Could not open side panel. Please try again.");
        }
      });
    }

    /**
     * Listen for IOC updates from background script
     */
    function listenForIocUpdates() {
      chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
        if (message.type === 'updateIocs') {
          // Only update if this is for the currently active tab
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

          if (!tab || tab.id !== message.tabId) {
            return; // Ignore updates for other tabs
          }

          // Update the badge count
          const badge = document.getElementById("ioc-count-badge");
          const btn = document.getElementById("sidebar-toggle");

          if (badge && btn) {
            const count = message.iocs?.length || 0;
            badge.textContent = count.toString();
            btn.disabled = count === 0;

            if (count > 0) {
              btn.title = `Open IOC Sidebar (${count} IOC${count !== 1 ? 's' : ''} found)`;
            } else {
              btn.title = 'No IOCs found on this page';
            }
          }
        }
      });
    }

    /**
     * Load configuration and populate UI
     */
    async function loadConfigAndPopulate() {
      try {
        await populateCategories(categorySelect, noCategoriesHint, huntBtn);
        await initTabGroupInput(tabGroupInput, noGroupCheckbox);
        await initDomainToggle(); // Initialize domain toggle FIRST
        await initHighlightToggle(); // Then highlight toggle (may be disabled by domain)
        await initSidebarButton();
        listenForIocUpdates();
        updateUrlCount(urlCountSpan, categorySelect);
        updateValueInputState(); // Update value input based on selected category
      } catch (error) {
        console.error("Error loading popup:", error);
        categorySelect.innerHTML = "";
        noCategoriesHint.style.display = "block";
        huntBtn.disabled = true;
      }
    }

    /**
     * Update value input state based on selected category
     */
    function updateValueInputState() {
      const usableJson = categorySelect.dataset.usableJson || "[]";
      let usable;
      try {
        usable = JSON.parse(usableJson);
      } catch {
        usable = [];
      }

      const idx = parseInt(categorySelect.value || "-1", 10);
      const block = !Number.isNaN(idx) && usable[idx] ? usable[idx] : null;

      if (!block) {
        valueInput.disabled = false;
        valueInput.placeholder = "Enter value to hunt on";
        return;
      }

      // Check if category requires token (use requiresToken field)
      const requiresToken = typeof block.requiresToken === "boolean" ? block.requiresToken : true;

      console.log("[MH popup] updateValueInputState:", {
        category: block.category,
        requiresToken,
        blockData: block
      });

      if (!requiresToken) {
        // Category explicitly doesn't require a token
        valueInput.disabled = true;
        valueInput.value = "";
        valueInput.placeholder = "This category doesn't require a value";
      } else {
        // Category requires token
        valueInput.disabled = false;
        valueInput.placeholder = "Enter value to hunt on";
      }
    }

    /**
     * Execute hunt from popup
     */
    async function executeHunt() {
      await runHunt(categorySelect, valueInput, tabGroupInput, noGroupCheckbox);
    }

    // -------- Event Wiring --------

    await loadConfigAndPopulate();

    huntBtn.addEventListener("click", executeHunt);

    valueInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        executeHunt();
      }
    });

    tabGroupInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        executeHunt();
      }
    });

    categorySelect.addEventListener("change", () => {
      updateUrlCount(urlCountSpan, categorySelect);
      updateValueInputState(); // Update value input based on new selection
    });

    optionsBtn.addEventListener("click", () => {
      if (chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      } else {
        window.open(chrome.runtime.getURL("options/options.html"));
      }
    });

  } catch (error) {
    console.error("[MH popup] Fatal error during initialization:", error);
    document.body.innerHTML = `
      <div style="padding: 20px; color: red;">
        <h3>Error Loading Popup</h3>
        <p>${error.message}</p>
        <p>Check console for details.</p>
      </div>
    `;
  }
})();
