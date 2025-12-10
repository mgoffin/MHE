// hunt-engine.js
// Core hunt execution logic - tab creation and grouping

import { buildUrlFromTemplate } from '../lib/token-engine.js';
import { debugLog, debugWarn } from '../lib/debug-logger.js';

/**
 * Create a single tab and return a promise
 * @param {string} url - URL to open
 * @returns {Promise<chrome.tabs.Tab|null>}
 */
export function createTabPromise(url) {
  return new Promise((resolve) => {
    chrome.tabs.create({ url, active: false }, (tab) => {
      if (chrome.runtime.lastError) {
        console.error("Error creating tab:", chrome.runtime.lastError);
        resolve(null);
      } else {
        resolve(tab);
      }
    });
  });
}

/**
 * Group tabs into a named tab group
 * @param {number[]} tabIds - Array of tab IDs to group
 * @param {string} groupName - Name for the tab group
 */
export function groupTabsInNamedGroup(tabIds, groupName) {
  debugLog("groupTabsInNamedGroup called:", tabIds, groupName);
  if (!tabIds.length) return;
  if (!chrome.tabGroups || !chrome.tabs.group) {
    debugLog("tabGroups API not available; skipping grouping.");
    return;
  }

  const safeName = (groupName && groupName.trim()) || "Hunting!";

  chrome.windows.getCurrent({ populate: false }, (win) => {
    if (chrome.runtime.lastError || !win) {
      console.error("Error getting current window:", chrome.runtime.lastError);
      return;
    }

    const windowId = win.id;

    chrome.tabGroups.query({ windowId, title: safeName }, (groups) => {
      if (chrome.runtime.lastError) {
        console.error("Error querying tab groups:", chrome.runtime.lastError);
        chrome.tabs.group({ tabIds }, (groupId) => {
          if (chrome.runtime.lastError || typeof groupId !== "number") return;
          chrome.tabGroups.update(groupId, { title: safeName, color: "blue" });
        });
        return;
      }

      if (groups && groups.length > 0) {
        const groupId = groups[0].id;
        debugLog("Reusing existing group:", groupId);
        chrome.tabs.group({ tabIds, groupId }, () => {
          if (chrome.runtime.lastError) {
            console.error(
              "Error grouping tabs into existing group:",
              chrome.runtime.lastError
            );
          }
        });
      } else {
        debugLog("Creating new tab group with name:", safeName);
        chrome.tabs.group({ tabIds }, (groupId) => {
          if (chrome.runtime.lastError || typeof groupId !== "number") {
            console.error("Error creating new tab group:", chrome.runtime.lastError);
            return;
          }
          chrome.tabGroups.update(groupId, { title: safeName, color: "blue" });
        });
      }
    });
  });
}

/**
 * Open multiple tabs and optionally group them
 * @param {string[]} urls - Array of URLs to open
 * @param {string} groupName - Tab group name
 * @param {Object} options - Additional options
 * @param {boolean} options.ignoreRememberSetting - Whether to ignore "remember tab group" setting
 */
export async function openTabsForUrls(urls, groupName, options = {}) {
  debugLog("openTabsForUrls called with", urls.length, "URLs; groupName:", groupName);

  const { ignoreRememberSetting = false } = options;

  const createPromises = urls.map((url) => createTabPromise(url));

  const tabs = await Promise.all(createPromises);
  const tabIds = tabs
    .filter((t) => t && typeof t.id === "number")
    .map((t) => t.id);

  debugLog("Tabs created with IDs:", tabIds);
  if (!tabIds.length) return;

  // Get settings to check if we should remember tab group name
  chrome.storage.sync.get(["huntSettings"], (result) => {
    const settings = result.huntSettings || {};
    const remember = !ignoreRememberSetting && !!settings.rememberTabGroupName;
    const lastName = settings.lastTabGroupName || "Hunting!";
    const nameToUse = remember ? lastName : groupName || "Hunting!";
    debugLog("Using tab group name:", nameToUse, "remember:", remember);
    groupTabsInNamedGroup(tabIds, nameToUse);
  });
}

/**
 * Build an ordered hunt plan from a category
 * @param {Object} category - Category object
 * @param {number} categoryIndex - Index of the category
 * @returns {Array} Hunt plan with ordered steps
 */
export function buildCategoryHuntPlan(category, categoryIndex) {
  if (!category || typeof category !== "object") return [];

  const urls = Array.isArray(category.urls) ? category.urls : [];
  const tabGroups = Array.isArray(category.tabGroups) ? category.tabGroups : [];
  let layout = Array.isArray(category.layout) ? category.layout : [];

  // Fallback if layout missing: synthesize something sane
  if (!layout.length) {
    layout = [];
    urls.forEach((u, idx) => {
      layout.push({ kind: "url", urlIndex: idx });
    });
    tabGroups.forEach((g, idx) => {
      layout.push({ kind: "tabGroup", tabGroupIndex: idx });
    });
  }

  const plan = [];

  layout.forEach((entry) => {
    if (!entry || typeof entry !== "object") return;

    if (entry.kind === "url") {
      const ui = typeof entry.urlIndex === "number" ? entry.urlIndex : -1;
      if (ui >= 0 && ui < urls.length) {
        const url = urls[ui];
        if (typeof url === "string" && url.trim().length > 0) {
          plan.push({
            type: "url",
            url,
            categoryIndex,
            urlIndex: ui
          });
        }
      }
    } else if (entry.kind === "tabGroup") {
      const gi =
        typeof entry.tabGroupIndex === "number" ? entry.tabGroupIndex : -1;
      if (gi >= 0 && gi < tabGroups.length) {
        const group = tabGroups[gi];
        if (!group || typeof group !== "object") return;

        const gUrls = Array.isArray(group.urls) ? group.urls : [];
        const cleanUrls = gUrls.filter(
          (u) => typeof u === "string" && u.trim().length > 0
        );
        if (!cleanUrls.length) return;

        plan.push({
          type: "tabGroup",
          name:
            typeof group.name === "string" && group.name.trim()
              ? group.name.trim()
              : "Tab Group",
          urls: cleanUrls,
          categoryIndex,
          tabGroupIndex: gi
        });
      }
    }
  });

  return plan;
}

/**
 * Execute a category hunt with token replacement and tab grouping
 * @param {Object} category - Category object
 * @param {number} categoryIndex - Index of the category
 * @param {string} tokenValue - Token value for replacement
 * @param {Object} options - Hunt options
 * @param {string} options.tabGroupName - Tab group name for category URLs
 * @param {boolean} options.dontGroupCategoryUrls - Whether to skip grouping category URLs
 */
export async function runCategoryHunt(category, categoryIndex, tokenValue, options = {}) {
  const plan = buildCategoryHuntPlan(category, categoryIndex);
  const dontGroupCategoryUrls = !!options.dontGroupCategoryUrls;
  const popupGroupName = options.tabGroupName || "Hunting!";

  // CASE 1: "Don't group Category URLs" → strict layout order, including Tab Groups
  if (dontGroupCategoryUrls) {
    for (const step of plan) {
      if (step.type === "url") {
        const tpl = step.url;
        if (typeof tpl !== "string" || !tpl.trim()) continue;

        try {
          const finalUrl = await buildUrlFromTemplate(tpl, tokenValue);
          if (!finalUrl) continue;
          await createTabPromise(finalUrl);
        } catch (err) {
          console.error("Error building URL from template (ungrouped):", err);
        }
      } else if (step.type === "tabGroup") {
        const groupUrls = Array.isArray(step.urls) ? step.urls : [];
        if (!groupUrls.length) continue;

        try {
          // Build all URLs for this Tab Group in order
          const finalUrls = [];
          for (const tpl of groupUrls) {
            if (typeof tpl !== "string" || !tpl.trim()) continue;
            const finalUrl = await buildUrlFromTemplate(tpl, tokenValue);
            if (finalUrl) finalUrls.push(finalUrl);
          }

          if (!finalUrls.length) continue;

          // Create the group's tabs in order, then group them
          const tabIds = [];
          for (const url of finalUrls) {
            const tab = await createTabPromise(url);
            if (tab && typeof tab.id === "number") {
              tabIds.push(tab.id);
            }
          }

          if (tabIds.length) {
            groupTabsInNamedGroup(
              tabIds,
              step.name && step.name.trim() ? step.name.trim() : "Tab Group"
            );
          }
        } catch (err) {
          console.error("Error building/creating Tab Group tabs:", err);
        }
      }
    }

    return;
  }

  // CASE 2: Group Category URLs in a single Tab Group + separate Category Tab Groups
  const categoryUrlPromises = [];
  const tabGroupRuns = [];

  plan.forEach((step) => {
    if (step.type === "url") {
      const tpl = step.url;
      if (typeof tpl !== "string" || !tpl.trim()) return;

      categoryUrlPromises.push(
        buildUrlFromTemplate(tpl, tokenValue).catch((err) => {
          console.error("Error building URL from template (grouped):", err);
          return null;
        })
      );
    } else if (step.type === "tabGroup") {
      const groupUrls = Array.isArray(step.urls) ? step.urls : [];
      const tgPromises = groupUrls.map((tpl) =>
        buildUrlFromTemplate(tpl, tokenValue).catch((err) => {
          console.error("Error building URL from tabGroup template:", err);
          return null;
        })
      );

      tabGroupRuns.push({
        name: step.name,
        promises: tgPromises
      });
    }
  });

  if (categoryUrlPromises.length) {
    Promise.all(categoryUrlPromises)
      .then((resolvedUrls) => {
        const clean = resolvedUrls.filter(
          (u) => typeof u === "string" && u.length > 0
        );
        if (clean.length) {
          openTabsForUrls(clean, popupGroupName);
        }
      })
      .catch((err) => {
        console.error("Error resolving grouped category URLs:", err);
      });
  }

  tabGroupRuns.forEach((tg) => {
    Promise.all(tg.promises)
      .then((resolvedUrls) => {
        const clean = resolvedUrls.filter(
          (u) => typeof u === "string" && u.length > 0
        );
        if (!clean.length) return;

        openTabsForUrls(clean, tg.name, {
          ignoreRememberSetting: true
        });
      })
      .catch((err) => {
        console.error("Error resolving tabGroup URLs for:", tg.name, err);
      });
  });
}
