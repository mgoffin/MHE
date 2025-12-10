// omnibox.js
// Omnibox (address bar) integration for hunt command

import { ensureConfig } from '../lib/config-manager.js';
import { runCategoryHunt } from './hunt-engine.js';
import { anyUrlUsesTokens, getAllCategoryUrls } from '../lib/validators.js';
import { debugLog, debugWarn } from '../lib/debug-logger.js';

/**
 * Parse omnibox input into category query and value
 * @param {string} text - Raw omnibox input
 * @returns {Object} Parsed input with categoryQuery and value
 */
export function parseOmniboxInput(text) {
  const trimmed = (text || "").trim();
  if (!trimmed) {
    return { categoryQuery: null, value: "" };
  }

  const colonIdx = trimmed.indexOf(":");
  if (colonIdx > 0) {
    const categoryQuery = trimmed.slice(0, colonIdx).trim();
    const value = trimmed.slice(colonIdx + 1).trim();
    return { categoryQuery: categoryQuery || null, value };
  }

  return { categoryQuery: null, value: trimmed };
}

/**
 * Find all categories matching the input, sorted by relevance
 * @param {string} input - User input to match against categories
 * @param {Array} categories - Available categories
 * @returns {Array} Sorted array of matching categories
 */
function findMatchingCategories(input, categories) {
  if (!input || !categories.length) return categories;

  const q = input.toLowerCase();
  debugLog(`findMatchingCategories: searching for "${q}" (original: "${input}")`);

  const matches = {
    exact: [],
    startsWith: [],
    contains: []
  };

  // Categorize matches by type
  for (const cat of categories) {
    const catName = cat.category.toLowerCase();
    debugLog(`  Checking "${cat.category}" (lowercase: "${catName}")`);

    if (catName === q) {
      debugLog(`    ✓ Exact match!`);
      matches.exact.push(cat);
    } else if (catName.startsWith(q)) {
      debugLog(`    ✓ Starts with "${q}"!`);
      matches.startsWith.push(cat);
    } else if (catName.includes(q)) {
      debugLog(`    ✓ Contains "${q}"!`);
      matches.contains.push(cat);
    } else {
      debugLog(`    ✗ No match`);
    }
  }

  debugLog(`  Results: ${matches.exact.length} exact, ${matches.startsWith.length} startsWith, ${matches.contains.length} contains`);

  // Sort by match position (earlier in string), then by length (shorter first), then alphabetically
  const sortByBestMatch = (a, b) => {
    const aLower = a.category.toLowerCase();
    const bLower = b.category.toLowerCase();
    const aIndex = aLower.indexOf(q);
    const bIndex = bLower.indexOf(q);

    // 1. Prioritize matches that appear earlier in the string
    if (aIndex !== bIndex) return aIndex - bIndex;

    // 2. If same position, prioritize shorter names (more specific/concise)
    if (a.category.length !== b.category.length) {
      return a.category.length - b.category.length;
    }

    // 3. Finally, sort alphabetically
    return a.category.localeCompare(b.category);
  };

  matches.exact.sort(sortByBestMatch);
  matches.startsWith.sort(sortByBestMatch);
  matches.contains.sort(sortByBestMatch);

  // Combine: exact first, then startsWith, then contains
  return [...matches.exact, ...matches.startsWith, ...matches.contains];
}/**
 * Find best matching category for the given input
 * @param {string} input - User input to match against categories
 * @param {Array} categories - Available categories
 * @returns {Object|null} Best matching category or null
 */
function findBestCategoryMatch(input, categories) {
  const matches = findMatchingCategories(input, categories);
  return matches.length > 0 ? matches[0] : null;
}

/**
 * Handle omnibox input changes and provide suggestions
 * @param {string} text - Current input text
 * @param {Function} suggest - Chrome suggest callback
 */
export async function handleOmniboxInputChanged(text, suggest) {
  debugLog("omnibox.onInputChanged:", text);
  const { categoryQuery, value } = parseOmniboxInput(text);

  const config = await ensureConfig();

  debugLog("Omnibox total categories in config:", config.length);

  let items = config.filter(
    (item) =>
      item &&
      typeof item.category === "string" &&
      Array.isArray(item.urls) &&
      item.urls.length > 0
  );

  debugLog("Omnibox usable categories:", items.map((i) => i.category));

  // Log any categories that were filtered out
  const filtered = config.filter(item => !items.includes(item));
  if (filtered.length > 0) {
    debugLog("Omnibox filtered out categories:", filtered.map(f => ({
      name: f?.category,
      reason: !f ? "null/undefined" :
              typeof f.category !== "string" ? "category not string" :
              !Array.isArray(f.urls) ? "urls not array" :
              f.urls.length === 0 ? "urls empty" : "unknown"
    })));
  }

  if (!items.length) {
    suggest([]);
    return;
  }

  let matchingCategories = items;
  let displayValue = value;
  let isFiltering = false;

  // Filter categories based on what user is typing
  if (categoryQuery) {
    // User typed "category: value" - filter and sort categories by category part
    matchingCategories = findMatchingCategories(categoryQuery, items);
    isFiltering = true;
    debugLog(`Filtering categories by "${categoryQuery}": found ${matchingCategories.length} matches`);
  } else if (text.trim()) {
    // User typing without colon - try to filter categories by input
    // This helps users find categories by name (e.g., "News" matches "News & Dashboards")
    debugLog(`Attempting to match input "${text.trim()}" against ${items.length} categories`);
    debugLog(`Available categories:`, items.map(i => i.category));

    const categoryMatches = findMatchingCategories(text.trim(), items);
    debugLog(`findMatchingCategories returned ${categoryMatches.length} matches:`, categoryMatches.map(c => c.category));

    if (categoryMatches.length > 0) {
      // We found category name matches - show those
      matchingCategories = categoryMatches;
      displayValue = "";  // Clear value since we're in category selection mode
      isFiltering = true;
      debugLog(`Filtering categories by input "${text.trim()}": found ${matchingCategories.length} matches`);
    } else {
      // No category matches - treat input as token value for all categories
      displayValue = text.trim();
      isFiltering = false;
      debugLog(`No category matches for "${text.trim()}", treating as token value`);
    }
  }

  // Build suggestions array - show ALL matching categories (Chrome limits to ~6 visible)
  const suggestions = [];

  // Set the first match as the default suggestion (appears in main omnibox field)
  if (matchingCategories.length > 0) {
    const firstCat = matchingCategories[0];
    const escapedFirstName = firstCat.category
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const isFirstTokenFree = firstCat.requiresToken === false;

    let defaultDescription;
    if (isFiltering && !displayValue) {
      // Category selection mode
      if (isFirstTokenFree) {
        defaultDescription = `Hunt in <url>${escapedFirstName}</url> (no value needed) ⭐`;
      } else {
        defaultDescription = `Select <url>${escapedFirstName}</url> category (press Enter or type colon) ⭐`;
      }
    } else if (displayValue) {
      const escapedVal = displayValue
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      defaultDescription = `Hunt <match>${escapedVal}</match> in <url>${escapedFirstName}</url> ⭐`;
    } else {
      defaultDescription = `Hunt in <url>${escapedFirstName}</url> ⭐`;
    }

    chrome.omnibox.setDefaultSuggestion({ description: defaultDescription });
  }

  // Determine how many suggestions to show based on filtering
  const maxSuggestions = isFiltering ? Math.min(10, matchingCategories.length) : 6;

  // Start from index 1 since index 0 is already shown as default suggestion
  for (let i = 1; i < maxSuggestions && i < matchingCategories.length; i++) {
    const cat = matchingCategories[i];

    let content, description;
    const escapedName = cat.category
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const escapedVal = (displayValue || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const isTokenFree = cat.requiresToken === false;

    if (categoryQuery && value) {
      // Format: "category: value" with value
      content = `${cat.category}: ${value}`;
      description = `Hunt <match>${escapedVal}</match> in <dim>${escapedName}</dim>`;
    } else if (categoryQuery && !value) {
      // Format: "category:" waiting for value
      content = `${cat.category}: `;
      if (isTokenFree) {
        description = `Hunt in <dim>${escapedName}</dim> (no value needed)`;
      } else {
        description = `Type value to hunt in <dim>${escapedName}</dim>`;
      }
    } else if (isFiltering && !displayValue) {
      // User typing category name without colon - category selection mode
      content = isTokenFree ? cat.category : `${cat.category}: `;
      if (isTokenFree) {
        description = `Hunt in <dim>${escapedName}</dim> (no value needed)`;
      } else {
        description = `Select <dim>${escapedName}</dim> category`;
      }
    } else if (displayValue) {
      // Plain value, no category filtering
      content = `${cat.category}: ${displayValue}`;
      description = `Hunt <match>${escapedVal}</match> in <dim>${escapedName}</dim>`;
    } else {
      // Empty input
      content = `${cat.category}: `;
      if (isTokenFree) {
        description = `Hunt in <dim>${escapedName}</dim> (no value needed)`;
      } else {
        description = `Hunt in <dim>${escapedName}</dim>`;
      }
    }

    suggestions.push({ content, description });
  }

  debugLog(`Omnibox showing ${suggestions.length} suggestions`);
  suggest(suggestions);
}

/**
 * Handle omnibox input entered (user selected a suggestion or pressed Enter)
 * @param {string} text - Final input text
 * @param {string} disposition - How to open (currentTab, newForegroundTab, newBackgroundTab)
 */
export async function handleOmniboxInputEntered(text, disposition) {
  debugLog("omnibox.onInputEntered:", text, "disposition:", disposition);
  const { categoryQuery, value } = parseOmniboxInput(text);

  const config = await ensureConfig();

  // Only consider categories that have URLs
  const items = config.filter((item) => {
    if (!item || typeof item.category !== "string") return false;

    const hasTopLevelUrls =
      Array.isArray(item.urls) && item.urls.some((u) => typeof u === "string" && u.length > 0);

    const hasTabGroupUrls =
      Array.isArray(item.tabGroups) &&
      item.tabGroups.some(
        (g) =>
          g &&
          Array.isArray(g.urls) &&
          g.urls.some((u) => typeof u === "string" && u.length > 0)
      );

    return hasTopLevelUrls || hasTabGroupUrls;
  });

  debugLog(
    "Omnibox execution usable categories:",
    items.map((i) => i.category)
  );

  if (!items.length) {
    debugWarn("No usable categories for omnibox hunt.");
    return;
  }

  let chosen = null;
  let tokenValue = value;

  if (categoryQuery) {
    // User typed "category: value" - use the category part to find match
    chosen = findBestCategoryMatch(categoryQuery, items);
    debugLog(
      "Omnibox explicit category query:",
      categoryQuery,
      "chosen:",
      chosen?.category,
      "value:",
      tokenValue
    );
  } else if (text.trim()) {
    // User typed just a value - try to auto-detect category
    const detected = findBestCategoryMatch(text.trim(), items);
    if (detected) {
      chosen = detected;
      tokenValue = text.trim(); // Use their input as the token value
      debugLog(
        "Omnibox auto-detected category from input:",
        text.trim(),
        "→",
        chosen.category
      );
    }
  }

  if (!chosen) {
    chosen = items[0];
    tokenValue = value || text.trim(); // Use whatever they typed as the value
    debugLog("Omnibox fallback to first category:", chosen.category, "with value:", tokenValue);
  }

  if (!chosen) {
    debugWarn("No category chosen for omnibox hunt.");
    return;
  }

  // Check if this category uses tokens
  const allUrls = getAllCategoryUrls(chosen);

  if (!allUrls.length) {
    debugWarn("Chosen category has no valid URL templates.");
    return;
  }

  const usesTokens = anyUrlUsesTokens(allUrls);
  if (usesTokens && !tokenValue) {
    debugWarn(
      "Omnibox: URLs use tokens but no value was provided; aborting."
    );
    return;
  }

  const categoryIndex = config.indexOf(chosen);

  debugLog(
    "Omnibox hunt → category:",
    chosen.category,
    "| token value:",
    tokenValue,
    "| usesTokens:",
    usesTokens
  );

  // Execute hunt with default settings (grouped tabs)
  await runCategoryHunt(chosen, categoryIndex, tokenValue || "", {
    tabGroupName: "Hunting!",
    dontGroupCategoryUrls: false
  });
}
