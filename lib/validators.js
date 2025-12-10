// validators.js
// Input validation utilities

/**
 * Validate if a URL input is valid based on category requirements
 * @param {string} url - URL to validate
 * @param {boolean} requiresToken - Whether the category requires tokens
 * @returns {boolean} Whether the URL is valid
 */
export function isValidUrl(url, requiresToken = true) {
  const value = typeof url === "string" ? url.trim() : "";
  if (value.length === 0) return false;

  const hasToken = value.includes("{token_");

  // If category requires token, URL must have a token
  if (requiresToken && !hasToken) {
    return false;
  }

  return true;
}

/**
 * Validate if a category name is valid
 * @param {string} name - Category name to validate
 * @returns {boolean} Whether the name is valid
 *
 * NOTE: Currently unused. Commented out during cleanup (2024-12-02).
 * Validation moved inline to event handlers.
 * Kept for potential future API use.
 */
// export function isValidCategoryName(name) {
//   const value = typeof name === "string" ? name.trim() : "";
//   return value.length > 0;
// }

/**
 * Validate if a tab group name is valid
 * @param {string} name - Tab group name to validate
 * @returns {boolean} Whether the name is valid
 *
 * NOTE: Currently unused. Commented out during cleanup (2024-12-02).
 * Validation moved inline to event handlers.
 * Kept for potential future API use.
 */
// export function isValidTabGroupName(name) {
//   const value = typeof name === "string" ? name.trim() : "";
//   return value.length > 0;
// }

/**
 * Check if any URL in a list uses tokens
 * @param {string[]} urls - Array of URL templates
 * @returns {boolean} Whether any URL uses tokens
 */
export function anyUrlUsesTokens(urls) {
  if (!Array.isArray(urls)) return false;
  return urls.some(url =>
    typeof url === "string" && url.includes("{token_")
  );
}

/**
 * Get all URLs from a category (including tab groups)
 * @param {Object} category - Category object
 * @returns {string[]} Array of all URLs
 */
export function getAllCategoryUrls(category) {
  if (!category || typeof category !== "object") return [];

  const topLevelUrls = Array.isArray(category.urls) ? category.urls : [];
  const tabGroupUrls = Array.isArray(category.tabGroups)
    ? category.tabGroups.flatMap((g) =>
        Array.isArray(g.urls) ? g.urls : []
      )
    : [];

  return [...topLevelUrls, ...tabGroupUrls].filter(
    (u) => typeof u === "string" && u.length > 0
  );
}
