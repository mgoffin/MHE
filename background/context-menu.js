// context-menu.js
// Context menu management for right-click hunting

import { ensureConfig, getCategoryIndexByName } from '../lib/config-manager.js';
import { runCategoryHunt } from './hunt-engine.js';
import { getStorage } from '../lib/storage-utils.js';
import { debugLog, debugWarn } from '../lib/debug-logger.js';
import { refangValue, isDefanged } from '../lib/refang-utils.js';

const ROOT_ID = "hunt-selection-root";

/**
 * Build context menus from current configuration
 */
export async function buildContextMenus() {
  console.log("buildContextMenus called");

  // Remove all existing menus
  await new Promise((resolve) => {
    chrome.contextMenus.removeAll(() => {
      if (chrome.runtime.lastError) {
        console.error("Error clearing context menus:", chrome.runtime.lastError);
      }
      resolve();
    });
  });

  const config = await ensureConfig();

  const usable = config
    .map((item, idx) => ({ ...item, __index: idx }))
    .filter(
      (item) =>
        item &&
        typeof item.category === "string" &&
        Array.isArray(item.urls) &&
        item.urls.length > 0
    );

  console.log(
    "Context menu usable categories:",
    usable.map((u) => u.category)
  );

  if (!usable.length) return;

  // Create root menu
  await new Promise((resolve) => {
    chrome.contextMenus.create(
      {
        id: ROOT_ID,
        title: "Hunt selection in Multi-Hunt",
        contexts: ["selection"]
      },
      () => {
        if (chrome.runtime.lastError) {
          if (
            chrome.runtime.lastError.message &&
            chrome.runtime.lastError.message.includes("duplicate id")
          ) {
            console.warn(
              "Context menu root already exists; ignoring duplicate creation."
            );
          } else {
            console.error(
              "Error creating root context menu:",
              chrome.runtime.lastError
            );
          }
        }
        resolve();
      }
    );
  });

  // Create child menus for each category
  for (const item of usable) {
    await new Promise((resolve) => {
      chrome.contextMenus.create(
        {
          id: `hunt-selection-${item.__index}`,
          parentId: ROOT_ID,
          title: item.category,
          contexts: ["selection"]
        },
        () => {
          if (chrome.runtime.lastError) {
            console.error(
              "Error creating child context menu:",
              chrome.runtime.lastError
            );
          }
          resolve();
        }
      );
    });
  }
}

/**
 * Handle context menu clicks
 * @param {Object} info - Click info from Chrome
 */
export async function handleContextMenuClick(info) {
  console.log(
    "contextMenus.onClicked:",
    info.menuItemId,
    "selection:",
    info.selectionText
  );

  // We only care about our hunt items
  if (!info.menuItemId || !info.menuItemId.toString().startsWith("hunt-selection-")) {
    return;
  }

  const selectedText = (info.selectionText || "").trim();
  if (!selectedText) {
    console.log("No selection text; aborting context menu hunt.");
    return;
  }

  // Refang the selected text to convert defanged IOCs back to original form
  const refangedText = refangValue(selectedText);
  const wasDefanged = isDefanged(selectedText);

  if (wasDefanged) {
    console.log("Refanged IOC:", selectedText, "→", refangedText);
  }

  const catIndexStr = info.menuItemId.toString().replace("hunt-selection-", "");
  const catIndex = parseInt(catIndexStr, 10);
  if (Number.isNaN(catIndex)) {
    console.warn("Invalid category index from menu id:", info.menuItemId);
    return;
  }

  const config = await ensureConfig();
  const category = config[catIndex];

  if (!category || typeof category.category !== "string") {
    console.warn("Selected category is invalid or missing a name:", category);
    return;
  }

  console.log(
    "Context menu hunt -> category:",
    category.category,
    "index:",
    catIndex,
    "token value:",
    refangedText
  );

  // Execute hunt with default settings (grouped tabs) using refanged value
  await runCategoryHunt(category, catIndex, refangedText, {
    tabGroupName: "Hunting!",
    dontGroupCategoryUrls: false
  });
}
