// background.js
// Main service worker - coordinates all background functionality

import { ensureConfig, getCategoryIndexByName } from '../lib/config-manager.js';
import { buildContextMenus, handleContextMenuClick } from './context-menu.js';
import { handleOmniboxInputChanged, handleOmniboxInputEntered } from './omnibox.js';
import { runCategoryHunt, openTabsForUrls } from './hunt-engine.js';
import { buildUrlFromTemplate } from '../lib/token-engine.js';
import { getSettings } from '../lib/storage-utils.js';
import { debugLog, debugWarn, initDebugLogging } from '../lib/debug-logger.js';
import { refangValue, isDefanged } from '../lib/refang-utils.js';

// Initialize debug logging
(async () => {
  const settings = await getSettings();
  await initDebugLogging(settings);
  debugLog("Multi-Hunt SW loaded (ES6 modules).");
})();

// -------- IOC Data Storage --------

// Store IOCs per tab
const tabIocData = new Map(); // tabId -> { iocs: [], count: number }

/**
 * Get IOCs for a specific tab
 */
function getIocsForTab(tabId) {
  return tabIocData.get(tabId) || { iocs: [], count: 0 };
}

/**
 * Update IOCs for a specific tab
 */
function updateIocsForTab(tabId, iocs, count) {
  tabIocData.set(tabId, { iocs, count });

  // Update badge with IOC count
  updateBadgeForTab(tabId, count);

  // Update side panel if it's open
  chrome.runtime.sendMessage({
    type: 'updateIocs',
    tabId: tabId,
    iocs: iocs
  }).catch(() => {
    // Ignore errors if side panel isn't open
  });
}

/**
 * Update the extension badge for a specific tab
 */
function updateBadgeForTab(tabId, count) {
  if (count > 0) {
    const badgeText = count > 99 ? '99+' : count.toString();
    chrome.action.setBadgeText({ text: badgeText, tabId: tabId });
    chrome.action.setBadgeBackgroundColor({ color: '#4CAF50', tabId: tabId });
  } else {
    // Clear badge if no IOCs
    chrome.action.setBadgeText({ text: '', tabId: tabId });
  }
}

/**
 * Clear IOCs when tab is closed
 */
chrome.tabs.onRemoved.addListener((tabId) => {
  tabIocData.delete(tabId);
});

/**
 * Clear badge when switching tabs (badges are per-tab)
 */
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  const data = getIocsForTab(activeInfo.tabId);
  updateBadgeForTab(activeInfo.tabId, data.count);
});

// -------- Initialization --------

chrome.runtime.onInstalled.addListener(() => {
  debugLog("onInstalled fired; building context menus");
  buildContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  debugLog("onStartup fired; building context menus");
  buildContextMenus();
});

// -------- Storage Changes --------

chrome.storage.onChanged.addListener((changes, areaName) => {
  debugLog("storage.onChanged:", changes, "area:", areaName);
  if (areaName === "sync" && changes.huntConfig) {
    buildContextMenus();
  }
});

// -------- Context Menu --------

chrome.contextMenus.onClicked.addListener(handleContextMenuClick);

// -------- Omnibox --------

chrome.omnibox.onInputChanged.addListener(handleOmniboxInputChanged);
chrome.omnibox.onInputEntered.addListener(handleOmniboxInputEntered);

// -------- Popup Hunt Requests --------

chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
  // Handle IOC updates from content scripts
  if (message.type === 'iocUpdate') {
    const tabId = sender.tab?.id;
    if (tabId) {
      updateIocsForTab(tabId, message.iocs, message.count);
      debugLog(`[MH background] IOC update for tab ${tabId}: ${message.count} IOCs`);
    }
    return;
  }

  // Handle IOC data requests from side panel
  if (message.type === 'getIocs') {
    const tabId = message.tabId;
    const data = getIocsForTab(tabId);
    sendResponse(data);
    return true; // Keep channel open for async response
  }

  if (message.type === "popup-hunt") {
    const { categoryName, tokenValue, tabGroupName, dontGroupCategoryUrls } = message;

    // Refang the token value to convert defanged IOCs back to original form
    const refangedToken = refangValue(tokenValue || "");
    const wasDefanged = isDefanged(tokenValue || "");

    if (wasDefanged) {
      debugLog("Refanged token:", tokenValue, "→", refangedToken);
    }

    debugLog(
      "popup-hunt message received:",
      categoryName,
      refangedToken,
      tabGroupName,
      dontGroupCategoryUrls
    );

    const config = await ensureConfig();
    const categoryIndex = getCategoryIndexByName(config, categoryName);

    if (categoryIndex < 0) {
      debugWarn("Category not found:", categoryName);
      return;
    }

    const category = config[categoryIndex];

    await runCategoryHunt(category, categoryIndex, refangedToken, {
      tabGroupName,
      dontGroupCategoryUrls
    });
  }

  // Handle test URL hunt from options page
  if (message.type === "test-url-hunt") {
    const { url, tokenValue, tabGroupName } = message;

    // Refang the token value
    const refangedToken = refangValue(tokenValue || "");

    debugLog("test-url-hunt message received:", url, refangedToken, tabGroupName);

    const processedUrl = await buildUrlFromTemplate(url, refangedToken);

    await openTabsForUrls([processedUrl], tabGroupName, { dontGroupCategoryUrls: false });
  }

  // Handle test Tab Group hunt from options page
  if (message.type === "test-tabgroup-hunt") {
    const { urls, tokenValue, tabGroupName } = message;

    // Refang the token value
    const refangedToken = refangValue(tokenValue || "");

    debugLog("test-tabgroup-hunt message received:", urls.length, "URLs, tabGroupName:", tabGroupName);

    // Process all URLs with token replacement
    const processedUrls = await Promise.all(
      urls.map(url => buildUrlFromTemplate(url, refangedToken))
    );

    await openTabsForUrls(processedUrls, tabGroupName, { dontGroupCategoryUrls: false });
  }
});
