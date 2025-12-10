// bulk-add.js
// Bulk Add URL to Multiple Categories functionality

import { debugLog, debugWarn } from '../lib/debug-logger.js';

let selectedCategories = new Set();
let scheduleAutoSaveFunc = null;

/**
 * Check if a URL requires a token
 */
function urlRequiresToken(url) {
  return url.includes('{token_value}');
}

/**
 * Validate URL against selected categories
 * Returns { isValid: boolean, message: string }
 */
function validateBulkUrl(url, categoryIndices, config) {
  if (!url || url.trim() === '') {
    return { isValid: false, message: 'URL cannot be empty' };
  }

  if (categoryIndices.size === 0) {
    return { isValid: false, message: 'Select at least one category' };
  }

  const hasToken = urlRequiresToken(url);

  // Check if URL is valid for ALL selected categories
  for (const index of categoryIndices) {
    const category = config[index];
    if (!category) continue;

    const categoryRequiresToken = category.requiresToken !== false; // Default to true

    if (categoryRequiresToken && !hasToken) {
      return {
        isValid: false,
        message: `URL must include {token_value} for category "${category.category}"`
      };
    }

    if (!categoryRequiresToken && hasToken) {
      return {
        isValid: false,
        message: `URL should NOT include {token_value} for category "${category.category}"`
      };
    }
  }

  return { isValid: true, message: '' };
}

/**
 * Update the save button state based on validation
 */
function updateSaveButtonState(getConfigFunc) {
  const urlInput = document.getElementById('bulk-url-input');
  const saveBtn = document.getElementById('bulk-save-btn');
  const warningIcon = document.getElementById('bulk-url-warning');

  if (!urlInput || !saveBtn || !warningIcon) return;

  const url = urlInput.value.trim();
  const config = getConfigFunc();

  const validation = validateBulkUrl(url, selectedCategories, config);

  if (validation.isValid) {
    saveBtn.disabled = false;
    warningIcon.classList.add('hidden');
    warningIcon.title = '';
    urlInput.style.borderColor = '';
  } else {
    saveBtn.disabled = true;
    if (url && selectedCategories.size > 0) {
      warningIcon.classList.remove('hidden');
      warningIcon.title = validation.message;
      urlInput.style.borderColor = '#f44';
    } else {
      warningIcon.classList.add('hidden');
      warningIcon.title = '';
      urlInput.style.borderColor = '';
    }
  }
}

/**
 * Render the category checkboxes
 */
function renderCategoryCheckboxes(config) {
  const container = document.getElementById('bulk-datatypes-container');
  if (!container) return;

  container.innerHTML = '';

  config.forEach((category, index) => {
    const label = document.createElement('label');
    label.className = 'category-checkbox-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = index;
    checkbox.id = `bulk-category-${index}`;

    const text = document.createTextNode(' ' + category.category);

    // Add token requirement indicator
    const tokenIndicator = document.createElement('span');
    tokenIndicator.className = 'token-indicator';
    const requiresToken = category.requiresToken !== false;
    tokenIndicator.textContent = requiresToken ? ' (requires token)' : ' (no token)';
    tokenIndicator.style.color = '#999';
    tokenIndicator.style.fontSize = '0.9em';

    label.appendChild(checkbox);
    label.appendChild(text);
    label.appendChild(tokenIndicator);

    container.appendChild(label);
  });
}

/**
 * Save URL to selected categories
 */
function saveBulkUrl(getConfigFunc, setConfigFunc, renderFunc) {
  const urlInput = document.getElementById('bulk-url-input');
  if (!urlInput) return;

  const url = urlInput.value.trim();
  if (!url) return;

  const config = getConfigFunc();

  debugLog('[Bulk Add] Saving URL:', url);
  debugLog('[Bulk Add] Selected categories:', Array.from(selectedCategories));
  debugLog('[Bulk Add] Current config:', config);

  // Validate one more time
  const validation = validateBulkUrl(url, selectedCategories, config);
  if (!validation.isValid) {
    alert(validation.message);
    return;
  }

  // Add URL to all selected categories
  let addedCount = 0;
  for (const index of selectedCategories) {
    if (config[index]) {
      debugLog(`[Bulk Add] Checking category ${index}: "${config[index].category}"`);
      debugLog(`[Bulk Add] Current URLs:`, config[index].urls);

      const cat = config[index];

      // Ensure urls array exists
      if (!cat.urls) {
        cat.urls = [];
      }

      // Check if URL already exists in this category
      if (!cat.urls.includes(url)) {
        const newUrlIndex = cat.urls.length;
        cat.urls.push(url);

        // CRITICAL: Also add to layout array
        if (!Array.isArray(cat.layout)) {
          cat.layout = [];
        }

        // If layout is empty, populate it with existing items first
        if (cat.layout.length === 0) {
          // Add existing URLs (except the one we just added)
          for (let i = 0; i < cat.urls.length - 1; i++) {
            cat.layout.push({
              kind: "url",
              urlIndex: i
            });
          }
          // Add existing tab groups
          if (Array.isArray(cat.tabGroups) && cat.tabGroups.length > 0) {
            cat.tabGroups.forEach((tg, tgIndex) => {
              cat.layout.push({
                kind: "tabGroup",
                tabGroupIndex: tgIndex
              });
            });
          }
        }

        // Add new URL to layout
        cat.layout.push({
          kind: "url",
          urlIndex: newUrlIndex
        });

        addedCount++;
        debugLog(`[Bulk Add] Added URL to category ${index} at index ${newUrlIndex}`);
        debugLog(`[Bulk Add] Layout updated:`, cat.layout);
      } else {
        debugLog(`[Bulk Add] URL already exists in category ${index}`);
      }
    }
  }

  if (addedCount === 0) {
    alert('URL already exists in all selected categories.');
    return;
  }

  debugLog('[Bulk Add] Total categories updated:', addedCount);
  debugLog('[Bulk Add] Updated config:', config);

  // Update config
  setConfigFunc(config);

  // Re-render the main categories UI
  renderFunc();

  // Auto-save
  if (scheduleAutoSaveFunc) {
    scheduleAutoSaveFunc();
  }

  // Reset bulk add UI
  urlInput.value = '';
  selectedCategories.clear();

  // Uncheck all checkboxes
  const checkboxes = document.querySelectorAll('#bulk-datatypes-container input[type="checkbox"]');
  checkboxes.forEach(cb => cb.checked = false);

  // Update button state
  updateSaveButtonState(getConfigFunc);

  // Close the panel
  const panel = document.getElementById('bulk-add-panel');
  const toggleBtn = document.getElementById('bulk-add-toggle');
  if (panel) panel.classList.add('hidden');
  if (toggleBtn) toggleBtn.textContent = 'Show Bulk Add Panel';

  alert(`URL added to ${addedCount} ${addedCount === 1 ? 'category' : 'categories'}!`);
}

/**
 * Refresh the bulk add category checkboxes
 * Call this when categories are added/removed/renamed
 */
export function refreshBulkAddCategories(config) {
  const panel = document.getElementById('bulk-add-panel');
  // Only refresh if panel is visible
  if (panel && !panel.classList.contains('hidden')) {
    // Clear current selections since indices may have changed
    selectedCategories.clear();
    renderCategoryCheckboxes(config);
    debugLog('[Bulk Add] Category list refreshed');
  }
}

/**
 * Set up bulk add event listeners
 */
export function setupBulkAdd(getConfigFunc, setConfigFunc, renderFunc, scheduleAutoSave) {
  // Store the auto-save function
  scheduleAutoSaveFunc = scheduleAutoSave;

  const toggleBtn = document.getElementById('bulk-add-toggle');
  const panel = document.getElementById('bulk-add-panel');
  const urlInput = document.getElementById('bulk-url-input');
  const saveBtn = document.getElementById('bulk-save-btn');
  const cancelBtn = document.getElementById('bulk-cancel-btn');
  const container = document.getElementById('bulk-datatypes-container');

  if (!toggleBtn || !panel) {
    debugWarn('[Bulk Add] Required elements not found');
    return;
  }

  // Toggle panel visibility
  toggleBtn.addEventListener('click', () => {
    const isHidden = panel.classList.contains('hidden');

    if (isHidden) {
      panel.classList.remove('hidden');
      toggleBtn.textContent = 'Hide Bulk Add Panel';

      // Render category checkboxes
      const config = getConfigFunc();
      renderCategoryCheckboxes(config);
    } else {
      panel.classList.add('hidden');
      toggleBtn.textContent = 'Show Bulk Add Panel';
    }
  });

  // URL input validation
  if (urlInput) {
    urlInput.addEventListener('input', () => {
      updateSaveButtonState(getConfigFunc);
    });
  }

  // Category checkbox selection
  if (container) {
    container.addEventListener('change', (e) => {
      if (e.target.type === 'checkbox') {
        const categoryIndex = parseInt(e.target.value);

        if (e.target.checked) {
          selectedCategories.add(categoryIndex);
        } else {
          selectedCategories.delete(categoryIndex);
        }

        updateSaveButtonState(getConfigFunc);
      }
    });
  }

  // Save button
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      saveBulkUrl(getConfigFunc, setConfigFunc, renderFunc);
    });
  }

  // Cancel button
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      // Reset form
      if (urlInput) urlInput.value = '';
      selectedCategories.clear();

      // Uncheck all checkboxes
      const checkboxes = container.querySelectorAll('input[type="checkbox"]');
      checkboxes.forEach(cb => cb.checked = false);

      // Update button state
      updateSaveButtonState(getConfigFunc);

      // Close panel
      panel.classList.add('hidden');
      toggleBtn.textContent = 'Show Bulk Add Panel';
    });
  }

  debugLog('[Bulk Add] Event listeners initialized');
}
