// popup-controller.js
// Popup UI controller - handles hunt execution and UI updates

import { debugLog, debugWarn } from '../lib/debug-logger.js';
import { buildUrlFromTemplate } from '../lib/token-engine.js';
import { ensureConfig } from '../lib/config-manager.js';
import { getSettings, updateSettings } from '../lib/storage-utils.js';
import { anyUrlUsesTokens, getAllCategoryUrls } from '../lib/validators.js';

/**
 * Populate category dropdown with available categories
 * @param {HTMLSelectElement} categorySelect - Category select element
 * @param {HTMLElement} noCategoriesHint - Hint element for empty state
 * @param {HTMLButtonElement} huntBtn - Hunt button
 * @returns {Promise<void>}
 */
export async function populateCategories(categorySelect, noCategoriesHint, huntBtn) {
  categorySelect.innerHTML = "";

  const config = await ensureConfig();
  const settings = await getSettings();

  const usable = config
    .map((item, idx) => ({
      ...item,
      __index: idx
    }))
    .filter(
      (item) =>
        item &&
        typeof item.category === "string" &&
        Array.isArray(item.urls) &&
        item.urls.length > 0
    )
    .sort((a, b) => a.category.localeCompare(b.category));

  if (usable.length === 0) {
    const opt = document.createElement("option");
    opt.textContent = "No categories available";
    opt.value = "";
    categorySelect.appendChild(opt);
    categorySelect.disabled = true;
    noCategoriesHint.style.display = "block";
    huntBtn.disabled = true;
    categorySelect.dataset.usableJson = JSON.stringify([]);
    return;
  }

  usable.forEach((item, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = item.category;
    categorySelect.appendChild(opt);
  });

  categorySelect.disabled = false;
  noCategoriesHint.style.display = "none";
  huntBtn.disabled = false;

  categorySelect.dataset.usableJson = JSON.stringify(usable);

  // Restore last selected category if setting enabled
  if (settings.rememberLastCategory && settings.lastCategoryName) {
    const lastCategoryIndex = usable.findIndex(item => item.category === settings.lastCategoryName);
    if (lastCategoryIndex >= 0) {
      categorySelect.value = String(lastCategoryIndex);
    }
  }
}

/**
 * Update URL count display
 * @param {HTMLElement} urlCountSpan - URL count span element
 * @param {HTMLSelectElement} categorySelect - Category select element
 */
export function updateUrlCount(urlCountSpan, categorySelect) {
  const usableJson = categorySelect.dataset.usableJson || "[]";
  let usable;
  try {
    usable = JSON.parse(usableJson);
  } catch {
    usable = [];
  }
  const idx = parseInt(categorySelect.value || "-1", 10);
  const block = !Number.isNaN(idx) && usable[idx] ? usable[idx] : null;

  if (!urlCountSpan) return;
  if (!block) {
    urlCountSpan.textContent = "0";
    return;
  }
  const count = Array.isArray(block.urls) ? block.urls.length : 0;
  urlCountSpan.textContent = String(count);
}

/**
 * Initialize tab group input with remembered value
 * @param {HTMLInputElement} tabGroupInput - Tab group name input
 * @param {HTMLInputElement} noGroupCheckbox - No group checkbox (optional)
 * @returns {Promise<void>}
 */
export async function initTabGroupInput(tabGroupInput, noGroupCheckbox = null) {
  const settings = await getSettings();
  if (settings.rememberTabGroupName && settings.lastTabGroupName) {
    tabGroupInput.value = settings.lastTabGroupName;
  } else {
    tabGroupInput.value = "Hunting!";
  }

  // Initialize no group checkbox if provided and setting enabled
  if (noGroupCheckbox && noGroupCheckbox instanceof HTMLInputElement) {
    debugLog("[MH popup] initTabGroupInput:", {
      rememberDontGroupTabs: settings.rememberDontGroupTabs,
      dontGroupTabs: settings.dontGroupTabs,
      willCheck: settings.rememberDontGroupTabs ? (settings.dontGroupTabs || false) : false
    });

    if (settings.rememberDontGroupTabs) {
      noGroupCheckbox.checked = settings.dontGroupTabs || false;
    } else {
      noGroupCheckbox.checked = false; // Default to unchecked if not remembering
    }
  }
}

/**
 * Execute a hunt based on current UI state
 * @param {HTMLSelectElement} categorySelect - Category select element
 * @param {HTMLInputElement} valueInput - Value input element
 * @param {HTMLInputElement} tabGroupInput - Tab group name input
 * @param {HTMLInputElement} noGroupCheckbox - No group checkbox
 * @returns {Promise<void>}
 */
export async function runHunt(categorySelect, valueInput, tabGroupInput, noGroupCheckbox) {
  const usableJson = categorySelect.dataset.usableJson || "[]";

  let usable;
  try {
    usable = JSON.parse(usableJson);
  } catch (e) {
    console.error("Error parsing usable config from dataset:", e);
    usable = [];
  }

  if (!Array.isArray(usable) || usable.length === 0) {
    alert("No categories configured with URLs.");
    return;
  }

  const selectedIndexStr = categorySelect.value;
  if (selectedIndexStr === "") {
    alert("Select a category first.");
    return;
  }

  const idx = parseInt(selectedIndexStr, 10);
  if (Number.isNaN(idx) || !usable[idx]) {
    alert("Invalid category selection.");
    return;
  }

  const block = usable[idx];
  if (!block || typeof block.category !== "string") {
    alert("Selected category is invalid.");
    return;
  }

  const categoryName = block.category;
  const rawValue = valueInput.value.trim();
  const tabGroupName = tabGroupInput.value.trim() || "Hunting!";
  const dontGroup = noGroupCheckbox.checked;

  // Token & URL validation
  const allUrls = getAllCategoryUrls(block);

  if (!allUrls.length) {
    alert("This category has no valid URLs to hunt on.");
    return;
  }

  const anyTokens = anyUrlUsesTokens(allUrls);
  if (anyTokens && !rawValue) {
    alert(
      "This category has URLs with token placeholders (e.g. {token_value}). Please enter a value to hunt on."
    );
    return;
  }

  // Remember Tab Group Name setting
  const settings = await getSettings();
  if (settings.rememberTabGroupName) {
    await updateSettings({ lastTabGroupName: tabGroupName });
  }

  // Remember last category if setting enabled
  if (settings.rememberLastCategory) {
    await updateSettings({ lastCategoryName: categoryName });
  }

  // Remember don't group tabs setting if enabled
  if (settings.rememberDontGroupTabs) {
    debugLog("[MH popup] Saving dontGroupTabs:", dontGroup);
    await updateSettings({ dontGroupTabs: dontGroup });
  }

  // Delegate to background.js to execute the hunt
  chrome.runtime.sendMessage({
    type: "popup-hunt",
    categoryName,
    tokenValue: rawValue,
    tabGroupName,
    dontGroupCategoryUrls: dontGroup
  });
}
