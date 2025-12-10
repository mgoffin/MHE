// category-events.js
// Event handlers for category interactions

import { scheduleAutoSave } from './options.js';
import { anyUrlUsesTokens } from '../lib/validators.js';
import { debugLog, debugError, debugWarn } from '../lib/debug-logger.js';

/**
 * Set up all category event listeners
 * @param {HTMLElement} container - Categories container
 * @param {Function} getCurrentConfig - Function to get current config
 * @param {Function} setCurrentConfig - Function to set current config
 * @param {Function} rerender - Function to re-render UI
 */
export function setupCategoryEvents(container, getCurrentConfig, setCurrentConfig, rerender) {
  container.addEventListener("click", (event) => {
    handleCategoryClick(event, getCurrentConfig, setCurrentConfig, rerender);
  });

  container.addEventListener("input", (event) => {
    handleCategoryInput(event, getCurrentConfig);
  });

  container.addEventListener("dblclick", (event) => {
    handleDoubleClick(event);
  });

  container.addEventListener("keydown", (event) => {
    handleKeydown(event, getCurrentConfig);
  });

  container.addEventListener("blur", (event) => {
    handleBlur(event, getCurrentConfig, setCurrentConfig, rerender);
  }, true); // Use capture phase to catch blur on inputs
}

/**
 * Handle click events in categories container
 */
function handleCategoryClick(event, getCurrentConfig, setCurrentConfig, rerender) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const currentConfig = getCurrentConfig();

  // Category collapse/expand
  if (target.classList.contains("category-toggle")) {
    const card = target.closest(".data-type-card");
    if (!card) return;
    const body = card.querySelector(".category-body");
    if (!body) return;

    const isCollapsed = body.classList.toggle("collapsed");
    target.classList.toggle("collapsed", isCollapsed);
    return;
  }

  // Tab Group collapse/expand
  if (target.classList.contains("tg-toggle")) {
    const tgRow = target.closest(".tabgroup-card");
    if (!tgRow) return;
    const tgBody = tgRow.querySelector(".tg-body");
    if (!tgBody) return;

    const isCollapsed = tgBody.classList.toggle("collapsed");
    target.classList.toggle("collapsed", isCollapsed);
    return;
  }

  // Category Test Hunt
  if (target.classList.contains("dt-test")) {
    const card = target.closest(".data-type-card");
    if (!card) return;
    const catIndex = parseInt(card.dataset.categoryIndex || "-1", 10);
    if (catIndex < 0) return;
    runTestHuntForCategory(catIndex, currentConfig);
    return;
  }

  // Category edit
  if (target.classList.contains("dt-edit")) {
    const card = target.closest(".data-type-card");
    if (!card) return;
    const nameInput = card.querySelector(".data-type-name-input");
    if (!(nameInput instanceof HTMLInputElement)) return;

    // Store original value for cancel functionality
    nameInput.dataset.originalValue = nameInput.value;
    nameInput.readOnly = false;
    nameInput.focus();
    nameInput.selectionStart = nameInput.value.length;
    validateCategoryNameInput(nameInput, null);
    return;
  }

  // Category delete
  if (target.classList.contains("dt-delete")) {
    const card = target.closest(".data-type-card");
    if (!card) return;
    const catIndex = parseInt(card.dataset.categoryIndex || "-1", 10);

    const name = currentConfig[catIndex]?.category || "this category";
    const confirmed = confirm(`Delete the entire category "${name}" and all its URLs?`);
    if (!confirmed) return;

    currentConfig.splice(catIndex, 1);
    rerender();
    scheduleAutoSave();
    return;
  }

  // URL Test Hunt
  if (target.classList.contains("url-test")) {
    const row = target.closest(".url-row");
    if (!row) return;
    const catIndex = parseInt(row.dataset.categoryIndex || "-1", 10);
    const urlIndex = parseInt(row.dataset.urlIndex || "-1", 10);
    if (catIndex < 0 || urlIndex < 0) return;
    runTestHuntForUrl(catIndex, urlIndex, currentConfig);
    return;
  }

  // URL edit
  if (target.classList.contains("url-edit")) {
    const row = target.closest(".url-row");
    if (!row) return;
    const urlInput = row.querySelector(".url-input");
    const warningIcon = row.querySelector(".url-warning-icon");
    const testBtn = row.querySelector(".url-test");

    if (!(urlInput instanceof HTMLInputElement)) return;

    // Store original value for cancel functionality
    urlInput.dataset.originalValue = urlInput.value;
    urlInput.readOnly = false;
    urlInput.focus();
    urlInput.selectionStart = urlInput.value.length;

    if (testBtn instanceof HTMLButtonElement) {
      testBtn.disabled = false;
    }
    validateUrlInput(urlInput, null, warningIcon, currentConfig, row);
    return;
  }

  // URL delete
  if (target.classList.contains("url-delete")) {
    const row = target.closest(".url-row");
    if (!row) return;
    const catIndex = parseInt(row.dataset.categoryIndex || "-1", 10);
    const urlIndex = parseInt(row.dataset.urlIndex || "-1", 10);

    const urlValue = currentConfig[catIndex].urls[urlIndex] || "";
    const confirmed = confirm(`Delete this URL?\n\n${urlValue}`);
    if (!confirmed) return;

    currentConfig[catIndex].urls.splice(urlIndex, 1);

    // Update layout if it exists
    if (Array.isArray(currentConfig[catIndex].layout)) {
      currentConfig[catIndex].layout = currentConfig[catIndex].layout.filter(
        entry => !(entry.kind === "url" && entry.urlIndex === urlIndex)
      );
      // Adjust remaining URL indices
      currentConfig[catIndex].layout.forEach(entry => {
        if (entry.kind === "url" && entry.urlIndex > urlIndex) {
          entry.urlIndex--;
        }
      });
    }

    rerender();
    scheduleAutoSave();
    return;
  }

  // Add URL
  if (target.classList.contains("add-url-btn")) {
    const catIndex = parseInt(target.dataset.categoryIndex || "-1", 10);
    if (isNaN(catIndex) || catIndex < 0 || catIndex >= currentConfig.length) {
      return;
    }

    const cat = currentConfig[catIndex];

    if (!Array.isArray(cat.urls)) {
      cat.urls = [];
    }

    const newUrlIndex = cat.urls.length;
    cat.urls.push("https://");

    if (!Array.isArray(cat.layout)) {
      cat.layout = [];
    }

    // BUGFIX: If layout is empty, populate it with existing URLs and tab groups first
    // This ensures consistency when adding the first URL to a category that has tab groups
    if (cat.layout.length === 0) {
      // Add existing URLs to layout
      if (Array.isArray(cat.urls) && cat.urls.length > 1) { // > 1 because we just added one
        for (let i = 0; i < cat.urls.length - 1; i++) {
          cat.layout.push({
            kind: "url",
            urlIndex: i
          });
        }
      }
      // Add existing tab groups to layout
      if (Array.isArray(cat.tabGroups) && cat.tabGroups.length > 0) {
        cat.tabGroups.forEach((tg, tgIndex) => {
          cat.layout.push({
            kind: "tabGroup",
            tabGroupIndex: tgIndex
          });
        });
      }
    }

    cat.layout.push({
      kind: "url",
      urlIndex: newUrlIndex
    });

    rerender();
    scheduleAutoSave();

    // Auto-focus new URL row
    setTimeout(() => {
      const card = document.querySelector(`.data-type-card[data-category-index="${catIndex}"]`);
      if (!card) return;
      const rows = card.querySelectorAll(".url-row");
      if (!rows.length) return;
      const lastRow = rows[rows.length - 1];
      const urlInput = lastRow.querySelector(".url-input");
      const warningIcon = lastRow.querySelector(".url-warning-icon");
      const testBtn = lastRow.querySelector(".url-test");

      if (urlInput instanceof HTMLInputElement) {
        urlInput.dataset.originalValue = urlInput.value;
        urlInput.readOnly = false;
        urlInput.focus();
        // Position cursor after "https://" so user can start typing
        urlInput.selectionStart = urlInput.selectionEnd = "https://".length;
        if (testBtn instanceof HTMLButtonElement) {
          testBtn.disabled = false;
        }
        validateUrlInput(urlInput, null, warningIcon, currentConfig, lastRow);
      }
    }, 0);

    return;
  }

  // Add Tab Group
  if (target.classList.contains("add-tabgroup-btn")) {
    const catIndexStr = target.dataset.categoryIndex;
    const catIndex = catIndexStr ? parseInt(catIndexStr, 10) : -1;
    if (isNaN(catIndex) || catIndex < 0 || catIndex >= currentConfig.length) {
      return;
    }

    const cat = currentConfig[catIndex];

    if (!Array.isArray(cat.tabGroups)) {
      cat.tabGroups = [];
    }

    const newTabGroupIndex = cat.tabGroups.length;

    cat.tabGroups.push({
      name: "",
      urls: []
    });

    if (!Array.isArray(cat.layout)) {
      cat.layout = [];
    }

    // BUGFIX: If layout is empty, populate it with existing URLs first
    // This prevents URLs from disappearing when the first tab group is added
    if (cat.layout.length === 0 && Array.isArray(cat.urls) && cat.urls.length > 0) {
      cat.urls.forEach((url, urlIndex) => {
        cat.layout.push({
          kind: "url",
          urlIndex: urlIndex
        });
      });
    }

    cat.layout.push({
      kind: "tabGroup",
      tabGroupIndex: newTabGroupIndex
    });

    rerender();
    scheduleAutoSave();

    // Auto-focus new Tab Group name input
    setTimeout(() => {
      const card = document.querySelector(`.data-type-card[data-category-index="${catIndex}"]`);
      if (!card) return;
      const tgCards = card.querySelectorAll(".tabgroup-card");
      if (!tgCards.length) return;
      const lastTgCard = tgCards[tgCards.length - 1];
      const nameInput = lastTgCard.querySelector(".tabgroup-name-input");

      if (nameInput instanceof HTMLInputElement) {
        nameInput.dataset.originalValue = nameInput.value;
        nameInput.readOnly = false;
        nameInput.focus();
        nameInput.select(); // Select all so user can start typing
        validateTabGroupNameInput(nameInput, null);
      }
    }, 0);

    return;
  }

  // Test Tab Group (Run hunt for all URLs in Tab Group)
  if (target.classList.contains("tg-test")) {
    const tgCard = target.closest(".tabgroup-card");
    if (!tgCard) return;

    const catIndexStr = tgCard.dataset.categoryIndex;
    const tgIndexStr = tgCard.dataset.tabgroupIndex;
    const catIndex = catIndexStr ? parseInt(catIndexStr, 10) : -1;
    const tgIndex = tgIndexStr ? parseInt(tgIndexStr, 10) : -1;

    if (isNaN(catIndex) || isNaN(tgIndex) || catIndex < 0 || tgIndex < 0 || catIndex >= currentConfig.length) {
      console.error("Invalid Tab Group indices for test hunt");
      return;
    }

    const cat = currentConfig[catIndex];
    if (!Array.isArray(cat.tabGroups) || tgIndex >= cat.tabGroups.length) {
      console.error("Tab Group not found");
      return;
    }

    const tg = cat.tabGroups[tgIndex];
    const urls = Array.isArray(tg.urls) ? tg.urls : [];

    if (urls.length === 0) {
      alert("This Tab Group has no URLs to test.");
      return;
    }

    const tabGroupName = tg.name || "Test Tab Group";
    const tokenValue = prompt(
      `Enter a test value for token replacement (optional).\n\nThis will open ${urls.length} tab(s) in a group called "${tabGroupName}".`,
      ""
    );

    if (tokenValue === null) {
      // User cancelled
      return;
    }

    debugLog("Running test hunt for Tab Group:", tabGroupName, "URLs:", urls.length);

    // Send message to background to run the test hunt for all URLs in the Tab Group
    chrome.runtime.sendMessage({
      type: "test-tabgroup-hunt",
      urls: urls,
      tokenValue: tokenValue || "",
      tabGroupName: tabGroupName
    });

    return;
  }

  // Edit Tab Group name
  if (target.classList.contains("tg-edit")) {
    const tgCard = target.closest(".tabgroup-card");
    if (!tgCard) return;

    const nameInput = tgCard.querySelector(".tabgroup-name-input");

    if (nameInput instanceof HTMLInputElement) {
      // Store original value for cancel functionality
      nameInput.dataset.originalValue = nameInput.value;
      nameInput.readOnly = false;
      nameInput.focus();
      nameInput.selectionStart = nameInput.value.length;
      validateTabGroupNameInput(nameInput, null);
    }
    return;
  }

  // Delete Tab Group
  if (target.classList.contains("tg-delete")) {
    const tgCard = target.closest(".tabgroup-card");
    if (!tgCard) return;

    const catIndexStr = tgCard.dataset.categoryIndex;
    const tgIndexStr = tgCard.dataset.tabgroupIndex;
    const catIndex = catIndexStr ? parseInt(catIndexStr, 10) : -1;
    const tgIndex = tgIndexStr ? parseInt(tgIndexStr, 10) : -1;

    if (isNaN(catIndex) || isNaN(tgIndex) || catIndex < 0 || tgIndex < 0 || catIndex >= currentConfig.length) {
      return;
    }

    const cat = currentConfig[catIndex];
    if (!Array.isArray(cat.tabGroups) || tgIndex >= cat.tabGroups.length) {
      return;
    }

    const name = cat.tabGroups[tgIndex]?.name || "this Tab Group";
    const confirmed = confirm(`Delete Tab Group "${name}" and all its URLs?`);
    if (!confirmed) return;

    cat.tabGroups.splice(tgIndex, 1);

    // Update layout
    if (Array.isArray(cat.layout)) {
      cat.layout = cat.layout.filter(
        entry => !(entry.kind === "tabGroup" && entry.tabGroupIndex === tgIndex)
      );
      // Adjust remaining Tab Group indices
      cat.layout.forEach(entry => {
        if (entry.kind === "tabGroup" && entry.tabGroupIndex > tgIndex) {
          entry.tabGroupIndex--;
        }
      });
    }

    rerender();
    scheduleAutoSave();
    return;
  }

  // Tab Group URL Test
  if (target.classList.contains("tg-url-test")) {
    const row = target.closest(".tg-url-row");
    if (!row) return;
    const catIndex = parseInt(row.dataset.categoryIndex || "-1", 10);
    const tgIndex = parseInt(row.dataset.tabgroupIndex || "-1", 10);
    const urlIndex = parseInt(row.dataset.urlIndex || "-1", 10);
    if (catIndex < 0 || tgIndex < 0 || urlIndex < 0) return;
    runTestHuntForTabGroupUrl(catIndex, tgIndex, urlIndex, currentConfig);
    return;
  }

  // Tab Group URL edit
  if (target.classList.contains("tg-url-edit")) {
    const row = target.closest(".tg-url-row");
    if (!row) return;
    const urlInput = row.querySelector(".tg-url-input");
    const warningIcon = row.querySelector(".tg-url-warning-icon");
    const testBtn = row.querySelector(".tg-url-test");

    if (!(urlInput instanceof HTMLInputElement)) return;

    // Store original value for cancel functionality
    urlInput.dataset.originalValue = urlInput.value;
    urlInput.readOnly = false;
    urlInput.focus();
    urlInput.selectionStart = urlInput.value.length;

    if (testBtn instanceof HTMLButtonElement) {
      testBtn.disabled = false;
    }
    validateUrlInput(urlInput, null, warningIcon, currentConfig, row);
    return;
  }

  // Tab Group URL delete
  if (target.classList.contains("tg-url-delete")) {
    const row = target.closest(".tg-url-row");
    if (!row) return;
    const catIndex = parseInt(row.dataset.categoryIndex || "-1", 10);
    const tgIndex = parseInt(row.dataset.tabgroupIndex || "-1", 10);
    const urlIndex = parseInt(row.dataset.urlIndex || "-1", 10);

    const urlValue = currentConfig[catIndex].tabGroups[tgIndex].urls[urlIndex] || "";
    const confirmed = confirm(`Delete this URL from Tab Group?\n\n${urlValue}`);
    if (!confirmed) return;

    currentConfig[catIndex].tabGroups[tgIndex].urls.splice(urlIndex, 1);
    rerender();
    scheduleAutoSave();
    return;
  }

  // Add URL to Tab Group
  if (target.classList.contains("tg-add-url-btn")) {
    const catIndex = parseInt(target.dataset.categoryIndex || "-1", 10);
    const tgIndex = parseInt(target.dataset.tabgroupIndex || "-1", 10);

    if (isNaN(catIndex) || isNaN(tgIndex) || catIndex < 0 || tgIndex < 0 || catIndex >= currentConfig.length) {
      return;
    }

    const cat = currentConfig[catIndex];
    if (!Array.isArray(cat.tabGroups) || tgIndex >= cat.tabGroups.length) {
      return;
    }

    const tg = cat.tabGroups[tgIndex];
    if (!Array.isArray(tg.urls)) {
      tg.urls = [];
    }

    tg.urls.push("https://");
    rerender();
    scheduleAutoSave();

    // Auto-focus new URL row
    setTimeout(() => {
      const tgCard = document.querySelector(
        `.tabgroup-card[data-category-index="${catIndex}"][data-tabgroup-index="${tgIndex}"]`
      );
      if (!tgCard) {
        debugError('[Tab Group Add URL] Tab Group card not found:', { catIndex, tgIndex });
        return;
      }
      const rows = tgCard.querySelectorAll(".tg-url-row");
      if (!rows.length) {
        debugError('[Tab Group Add URL] No URL rows found in tab group');
        return;
      }
      const lastRow = rows[rows.length - 1];
      const urlInput = lastRow.querySelector(".tg-url-input");
      const saveBtn = lastRow.querySelector(".tg-url-save");
      const warningIcon = lastRow.querySelector(".tg-url-warning-icon");
      const testBtn = lastRow.querySelector(".tg-url-test");

      if (!urlInput) {
        debugError('[Tab Group Add URL] URL input not found');
        return;
      }

      if (!(urlInput instanceof HTMLInputElement)) {
        debugError('[Tab Group Add URL] URL input is not an HTMLInputElement:', urlInput);
        return;
      }

      debugLog('[Tab Group Add URL] Setting up new URL input:', {
        value: urlInput.value,
        readOnly: urlInput.readOnly,
        catIndex,
        tgIndex
      });

      urlInput.dataset.originalValue = urlInput.value;
      urlInput.readOnly = false;
      urlInput.focus();
      // Position cursor after "https://" so user can start typing
      urlInput.selectionStart = urlInput.selectionEnd = "https://".length;

      debugLog('[Tab Group Add URL] After setup:', {
        readOnly: urlInput.readOnly,
        focused: document.activeElement === urlInput,
        selectionStart: urlInput.selectionStart
      });      if (testBtn instanceof HTMLButtonElement) {
        testBtn.disabled = false;
      }

      if (saveBtn instanceof HTMLButtonElement) {
        validateUrlInput(urlInput, saveBtn, warningIcon, currentConfig, lastRow);
      } else {
        validateUrlInput(urlInput, null, warningIcon, currentConfig, lastRow);
      }
    }, 0);

    return;
  }

  // Requires token checkbox
  if (target.classList.contains("requires-token-checkbox")) {
    const catIndex = parseInt(target.dataset.categoryIndex || "-1", 10);
    if (catIndex < 0 || catIndex >= currentConfig.length) return;

    currentConfig[catIndex].requiresToken = target.checked;
    scheduleAutoSave();
    return;
  }
}

/**
 * Handle input events
 */
function handleCategoryInput(event, getCurrentConfig) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const currentConfig = getCurrentConfig();

  // Category name input
  if (target.classList.contains("data-type-name-input")) {
    const card = target.closest(".data-type-card");
    if (!card) return;
    const saveBtn = card.querySelector(".dt-save");
    validateCategoryNameInput(target, saveBtn);
    return;
  }

  // Tab Group name input
  if (target.classList.contains("tabgroup-name-input")) {
    const tgCard = target.closest(".tabgroup-card");
    if (!tgCard) return;
    const saveBtn = tgCard.querySelector(".tg-save");
    validateTabGroupNameInput(target, saveBtn);
    return;
  }

  // URL input
  if (target.classList.contains("url-input") || target.classList.contains("tg-url-input")) {
    const row = target.closest(".url-row, .tg-url-row");
    if (!row) return;
    const saveBtn = row.querySelector(".url-save, .tg-url-save");
    const warningIcon = row.querySelector(".url-warning-icon, .tg-url-warning-icon");
    validateUrlInput(target, saveBtn, warningIcon, currentConfig, row);
    return;
  }
}

/**
 * Validate category name input
 */
function validateCategoryNameInput(input, saveBtn) {
  if (!(input instanceof HTMLInputElement)) return false;

  const value = input.value.trim();
  const isValid = value.length > 0;
  const isEditMode = !input.readOnly;

  if (saveBtn instanceof HTMLButtonElement) {
    saveBtn.disabled = !isValid;
  }

  // Visual feedback for edit mode
  if (isEditMode) {
    if (isValid) {
      input.classList.remove("dt-input-invalid");
      input.classList.add("dt-input-valid");
    } else {
      input.classList.remove("dt-input-valid");
      input.classList.add("dt-input-invalid");
    }
  } else {
    // Not in edit mode - remove both classes
    input.classList.remove("dt-input-valid", "dt-input-invalid");
  }

  return isValid;
}

/**
 * Validate Tab Group Name input
 */
function validateTabGroupNameInput(input, saveBtn) {
  if (!(input instanceof HTMLInputElement)) return false;

  const value = input.value.trim();
  const isValid = value.length > 0;
  const isEditMode = !input.readOnly;

  if (saveBtn instanceof HTMLButtonElement) {
    saveBtn.disabled = !isValid;
  }

  // Visual feedback for edit mode
  if (isEditMode) {
    if (isValid) {
      input.classList.remove("tg-input-invalid");
      input.classList.add("tg-input-valid");
    } else {
      input.classList.remove("tg-input-valid");
      input.classList.add("tg-input-invalid");
    }
  } else {
    // Not in edit mode - remove both classes
    input.classList.remove("tg-input-valid", "tg-input-invalid");
  }

  return isValid;
}

/**
 * Validate URL input
 */
function validateUrlInput(input, saveBtn, warningIcon, currentConfig, row) {
  if (!(input instanceof HTMLInputElement)) return false;

  const value = input.value.trim();
  const isEditMode = !input.readOnly;

  // Get category index from row
  const catIndex = parseInt(row.dataset.categoryIndex || "-1", 10);
  if (catIndex < 0 || catIndex >= currentConfig.length) return false;

  const cat = currentConfig[catIndex];
  const requiresToken = typeof cat.requiresToken === "boolean" ? cat.requiresToken : true;

  let isValid = value.length > 0;
  let showWarning = false;

  if (isValid && requiresToken) {
    const hasToken = anyUrlUsesTokens([value]);
    if (!hasToken) {
      showWarning = true;
      isValid = false;
    }
  }

  if (saveBtn instanceof HTMLButtonElement) {
    saveBtn.disabled = !isValid;
  }

  // Visual feedback for edit mode
  if (isEditMode) {
    if (isValid) {
      input.classList.remove("url-input-invalid");
      input.classList.add("url-input-valid");
    } else {
      input.classList.remove("url-input-valid");
      input.classList.add("url-input-invalid");
    }
  } else {
    // Not in edit mode - remove both classes
    input.classList.remove("url-input-valid", "url-input-invalid");
  }

  if (warningIcon) {
    if (showWarning) {
      warningIcon.classList.remove("hidden");
    } else {
      warningIcon.classList.add("hidden");
    }
  }

  return isValid;
}

/**
 * Run test hunt for entire category
 */
function runTestHuntForCategory(catIndex, currentConfig) {
  const testValue = prompt("Enter a test value for the hunt:", "8.8.8.8");
  if (!testValue) return;

  const cat = currentConfig[catIndex];
  if (!cat) return;

  chrome.runtime.sendMessage({
    type: "popup-hunt",
    categoryName: cat.category,
    tokenValue: testValue,
    tabGroupName: "Test Hunt - " + cat.category,
    dontGroupCategoryUrls: false
  });
}

/**
 * Run test hunt for single URL
 */
function runTestHuntForUrl(catIndex, urlIndex, currentConfig) {
  const testValue = prompt("Enter a test value for this URL:", "8.8.8.8");
  if (!testValue) return;

  const cat = currentConfig[catIndex];
  if (!cat || !cat.urls || urlIndex >= cat.urls.length) return;

  const url = cat.urls[urlIndex];

  chrome.runtime.sendMessage({
    type: "test-url-hunt",
    url: url,
    tokenValue: testValue,
    tabGroupName: "Test: " + (cat.category || "URL")
  });
}

/**
 * Run test hunt for Tab Group URL
 */
function runTestHuntForTabGroupUrl(catIndex, tgIndex, urlIndex, currentConfig) {
  const testValue = prompt("Enter a test value for this URL:", "8.8.8.8");
  if (!testValue) return;

  const cat = currentConfig[catIndex];
  if (!cat || !cat.tabGroups || tgIndex >= cat.tabGroups.length) return;

  const tg = cat.tabGroups[tgIndex];
  if (!tg || !tg.urls || urlIndex >= tg.urls.length) return;

  const url = tg.urls[urlIndex];

  chrome.runtime.sendMessage({
    type: "test-url-hunt",
    url: url,
    tokenValue: testValue,
    tabGroupName: tg.name || "Test URL"
  });
}

/**
 * Handle double-click to enter edit mode
 */
function handleDoubleClick(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  // Category name double-click
  if (target.classList.contains("data-type-name-input")) {
    const card = target.closest(".data-type-card");
    if (!card) return;

    // Store original value for cancel functionality
    target.dataset.originalValue = target.value;
    target.readOnly = false;
    target.focus();
    // Place cursor at end instead of selecting all
    target.selectionStart = target.selectionEnd = target.value.length;
    validateCategoryNameInput(target, null);
    return;
  }

  // URL input double-click
  if (target.classList.contains("url-input") || target.classList.contains("tg-url-input")) {
    const row = target.closest(".url-row, .tg-url-row");
    if (!row) return;
    const warningIcon = row.querySelector(".url-warning-icon, .tg-url-warning-icon");
    const testBtn = row.querySelector(".url-test, .tg-url-test");

    // Store original value for cancel functionality
    target.dataset.originalValue = target.value;
    target.readOnly = false;
    target.focus();
    // Place cursor at end instead of selecting all
    target.selectionStart = target.selectionEnd = target.value.length;

    if (testBtn instanceof HTMLButtonElement) {
      testBtn.disabled = false;
    }
    return;
  }

  // Tab Group name double-click
  if (target.classList.contains("tabgroup-name-input")) {
    const tgCard = target.closest(".tabgroup-card");
    if (!tgCard) return;

    // Store original value for cancel functionality
    target.dataset.originalValue = target.value;
    target.readOnly = false;
    target.focus();
    // Place cursor at end instead of selecting all
    target.selectionStart = target.selectionEnd = target.value.length;
    validateTabGroupNameInput(target, null);
    return;
  }
}

/**
 * Handle keydown events (Enter to save)
 */
function handleKeydown(event, getCurrentConfig) {
  if (event.key !== 'Enter') return;

  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const currentConfig = getCurrentConfig();

  // Category name Enter key
  if (target.classList.contains("data-type-name-input")) {
    const card = target.closest(".data-type-card");
    if (!card) return;
    const catIndex = parseInt(card.dataset.categoryIndex || "-1", 10);

    const isValid = validateCategoryNameInput(target, null);
    if (!isValid) {
      alert("Category name cannot be empty.");
      return;
    }

    const newName = target.value.trim();
    currentConfig[catIndex].category = newName;
    scheduleAutoSave();

    target.readOnly = true;
    delete target.dataset.originalValue;
    target.classList.remove("dt-input-valid", "dt-input-invalid");
    event.preventDefault();
    return;
  }

  // URL input Enter key
  if (target.classList.contains("url-input")) {
    const row = target.closest(".url-row");
    if (!row) return;
    const catIndex = parseInt(row.dataset.categoryIndex || "-1", 10);
    const urlIndex = parseInt(row.dataset.urlIndex || "-1", 10);
    const warningIcon = row.querySelector(".url-warning-icon");
    const testBtn = row.querySelector(".url-test");

    const isValid = validateUrlInput(target, null, warningIcon, currentConfig, row);
    if (!isValid) {
      alert("URL must be non-empty and (when required by the category) include a {token_*} placeholder.");
      return;
    }

    const newUrl = target.value.trim();
    currentConfig[catIndex].urls[urlIndex] = newUrl;
    scheduleAutoSave();

    target.readOnly = true;
    delete target.dataset.originalValue;
    target.classList.remove("url-input-valid", "url-input-invalid");
    if (warningIcon) warningIcon.classList.add("hidden");

    if (testBtn instanceof HTMLButtonElement) {
      testBtn.disabled = false;
    }
    event.preventDefault();
    return;
  }

  // Tab Group URL input Enter key
  if (target.classList.contains("tg-url-input")) {
    const row = target.closest(".tg-url-row");
    if (!row) return;
    const catIndex = parseInt(row.dataset.categoryIndex || "-1", 10);
    const tgIndex = parseInt(row.dataset.tabgroupIndex || "-1", 10);
    const urlIndex = parseInt(row.dataset.urlIndex || "-1", 10);
    const warningIcon = row.querySelector(".tg-url-warning-icon");
    const testBtn = row.querySelector(".tg-url-test");

    const isValid = validateUrlInput(target, null, warningIcon, currentConfig, row);
    if (!isValid) {
      alert("URL must be non-empty and (when required by the category) include a {token_*} placeholder.");
      return;
    }

    const newUrl = target.value.trim();
    currentConfig[catIndex].tabGroups[tgIndex].urls[urlIndex] = newUrl;
    scheduleAutoSave();

    target.readOnly = true;
    delete target.dataset.originalValue;
    target.classList.remove("url-input-valid", "url-input-invalid");
    if (warningIcon) warningIcon.classList.add("hidden");

    if (testBtn instanceof HTMLButtonElement) {
      testBtn.disabled = false;
    }
    event.preventDefault();
    return;
  }

  // Tab Group name Enter key
  if (target.classList.contains("tabgroup-name-input")) {
    const tgCard = target.closest(".tabgroup-card");
    if (!tgCard) return;

    const catIndexStr = tgCard.dataset.categoryIndex;
    const tgIndexStr = tgCard.dataset.tabgroupIndex;
    const catIndex = catIndexStr ? parseInt(catIndexStr, 10) : -1;
    const tgIndex = tgIndexStr ? parseInt(tgIndexStr, 10) : -1;

    if (isNaN(catIndex) || isNaN(tgIndex) || catIndex < 0 || tgIndex < 0 || catIndex >= currentConfig.length) {
      return;
    }

    const cat = currentConfig[catIndex];
    if (!Array.isArray(cat.tabGroups) || tgIndex >= cat.tabGroups.length) {
      return;
    }

    const isValid = validateTabGroupNameInput(target, null);
    if (!isValid) {
      alert("Tab Group name cannot be empty.");
      return;
    }

    const newName = target.value.trim();
    cat.tabGroups[tgIndex].name = newName;

    target.readOnly = true;
    delete target.dataset.originalValue;
    target.classList.remove("tg-input-valid", "tg-input-invalid");

    scheduleAutoSave();
    event.preventDefault();
    return;
  }
}

/**
 * Handle blur events - prompt user when editing and clicking outside
 */
function handleBlur(event, getCurrentConfig, setCurrentConfig, rerender) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  // Store original value when entering edit mode (we'll use data attribute)
  // Category name blur
  if (target.classList.contains("data-type-name-input") && !target.readOnly) {
    const card = target.closest(".data-type-card");
    if (!card) return;

    const originalValue = target.dataset.originalValue || target.value;
    const currentValue = target.value.trim();

    // If value hasn't changed, just exit edit mode
    if (originalValue === currentValue) {
      target.readOnly = true;
      delete target.dataset.originalValue;
      target.classList.remove("dt-input-valid", "dt-input-invalid");
      return;
    }

    // Use setTimeout to allow click events to fire first (e.g., delete/edit buttons)
    setTimeout(() => {
      if (!target.readOnly) { // Still in edit mode
        const response = confirm(
          `You have unsaved changes.\n\nPress Enter to save changes.\n\nDo you want to save your changes?`
        );

        if (response) {
          // Trigger Enter key to save
          const enterEvent = new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true
          });
          target.dispatchEvent(enterEvent);
        } else {
          // Cancel - revert to original value
          target.value = originalValue;
          target.readOnly = true;
          delete target.dataset.originalValue;
          target.classList.remove("dt-input-valid", "dt-input-invalid");
        }
      }
    }, 150);
  }

  // URL input blur
  if ((target.classList.contains("url-input") || target.classList.contains("tg-url-input")) && !target.readOnly) {
    const originalValue = target.dataset.originalValue || target.value;
    const currentValue = target.value.trim();

    if (originalValue === currentValue) {
      target.readOnly = true;
      delete target.dataset.originalValue;
      target.classList.remove("url-input-valid", "url-input-invalid");
      return;
    }

    setTimeout(() => {
      if (!target.readOnly) {
        const response = confirm(
          `You have unsaved changes.\n\nPress Enter to save changes, or click Save.\n\nDo you want to save your changes?`
        );

        if (response) {
          // Trigger Enter key to save
          const enterEvent = new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true
          });
          target.dispatchEvent(enterEvent);
        } else {
          // Cancel - revert to original value
          target.value = originalValue;
          target.readOnly = true;
          delete target.dataset.originalValue;
          target.classList.remove("url-input-valid", "url-input-invalid");

          // Re-enable test button if it was disabled
          const row = target.closest(".url-row, .tg-url-row");
          if (row) {
            const testBtn = row.querySelector(".url-test, .tg-url-test");
            if (testBtn instanceof HTMLButtonElement) {
              testBtn.disabled = false;
            }
          }
        }
      }
    }, 150);
  }

  // Tab Group name blur
  if (target.classList.contains("tabgroup-name-input") && !target.readOnly) {
    const originalValue = target.dataset.originalValue || target.value;
    const currentValue = target.value.trim();

    if (originalValue === currentValue) {
      target.readOnly = true;
      delete target.dataset.originalValue;
      target.classList.remove("tg-input-valid", "tg-input-invalid");
      return;
    }

    setTimeout(() => {
      if (!target.readOnly) {
        const response = confirm(
          `You have unsaved changes.\n\nPress Enter to save changes, or click Save.\n\nDo you want to save your changes?`
        );

        if (response) {
          // Trigger Enter key to save
          const enterEvent = new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true
          });
          target.dispatchEvent(enterEvent);
        } else {
          // Cancel - revert to original value
          target.value = originalValue;
          target.readOnly = true;
          delete target.dataset.originalValue;
          target.classList.remove("tg-input-valid", "tg-input-invalid");
        }
      }
    }, 150);
  }
}

