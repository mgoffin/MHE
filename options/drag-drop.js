// drag-drop.js
// Drag and drop functionality for categories, URLs, and Tab Groups
// Uses visual spacing approach instead of indicator line for smoother UX

import { scheduleAutoSave } from './options.js';
import { debugLog, debugWarn, debugError } from '../lib/debug-logger.js';

let draggedElement = null;
let draggedData = null;
let lastDropTarget = null;
let lastDropPosition = null;

/**
 * Set up drag and drop event listeners
 * @param {HTMLElement} container - Categories container
 * @param {Function} getCurrentConfig - Function to get current config
 * @param {Function} rerender - Function to re-render UI
 */
export function setupDragAndDrop(container, getCurrentConfig, rerender) {
  container.addEventListener("dragstart", (e) => handleDragStart(e));
  container.addEventListener("dragend", (e) => handleDragEnd(e));
  container.addEventListener("dragover", (e) => handleDragOver(e));
  container.addEventListener("drop", (e) => handleDrop(e, getCurrentConfig, rerender));
}

/**
 * Handle drag start
 */
function handleDragStart(e) {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;

  // Check if this is a draggable row
  if (!target.classList.contains("draggable-row")) return;

  // Prevent dragging if any input within this element is being edited
  const inputs = target.querySelectorAll('input[type="text"]');
  for (const input of inputs) {
    if (input instanceof HTMLInputElement && input.readOnly === false) {
      e.preventDefault();
      return;
    }
  }

  // Also check if the element itself contains a focused input
  const activeElement = document.activeElement;
  if (activeElement instanceof HTMLInputElement &&
      activeElement.readOnly === false &&
      target.contains(activeElement)) {
    e.preventDefault();
    return;
  }

  draggedElement = target;
  target.classList.add("dragging");

  // Determine what's being dragged
  if (target.classList.contains("url-row")) {
    draggedData = {
      type: "url",
      catIndex: parseInt(target.dataset.categoryIndex || "-1", 10),
      urlIndex: parseInt(target.dataset.urlIndex || "-1", 10),
      layoutIndex: parseInt(target.dataset.layoutIndex || "-1", 10)
    };
  } else if (target.classList.contains("tabgroup-card")) {
    draggedData = {
      type: "tabgroup",
      catIndex: parseInt(target.dataset.categoryIndex || "-1", 10),
      tgIndex: parseInt(target.dataset.tabgroupIndex || "-1", 10),
      layoutIndex: parseInt(target.dataset.layoutIndex || "-1", 10)
    };
  } else if (target.classList.contains("tg-url-row")) {
    draggedData = {
      type: "tg-url",
      catIndex: parseInt(target.dataset.categoryIndex || "-1", 10),
      tgIndex: parseInt(target.dataset.tabgroupIndex || "-1", 10),
      urlIndex: parseInt(target.dataset.urlIndex || "-1", 10)
    };
  }

  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", ""); // Required for Firefox
}

/**
 * Handle drag end
 */
function handleDragEnd(e) {
  if (draggedElement) {
    draggedElement.classList.remove("dragging");
  }

  // Clear all drop zones
  clearAllDropZones();

  draggedElement = null;
  draggedData = null;
  lastDropTarget = null;
  lastDropPosition = null;
}

/**
 * Handle drag over
 */
function handleDragOver(e) {
  if (!draggedData) return;

  e.preventDefault();
  e.dataTransfer.dropEffect = "move";

  const result = findDropTarget(e.target, e.clientY);
  if (!result) {
    clearAllDropZones();
    lastDropTarget = null;
    lastDropPosition = null;
    return;
  }

  const { target, position } = result;

  // Only update if something changed
  if (target !== lastDropTarget || position !== lastDropPosition) {
    lastDropTarget = target;
    lastDropPosition = position;
    showDropZone(target, position);
  }
}

/**
 * Find the appropriate drop target and position
 * @returns {Object|null} { target: HTMLElement, position: 'before'|'after'|'inside' }
 */
function findDropTarget(element, clientY) {
  if (!(element instanceof HTMLElement)) return null;

  let dropTarget = null;

  // For dragging category URLs - can drop in category list OR inside Tab Groups
  if (draggedData.type === "url") {
    // First, try to find Tab Group URL list (for moving URL into Tab Group)
    const tgUrlList = element.closest(".tg-url-list");
    if (tgUrlList) {
      const catIndex = parseInt(tgUrlList.dataset.categoryIndex || "-1", 10);
      debugLog("findDropTarget: Found .tg-url-list, catIndex:", catIndex, "draggedData.catIndex:", draggedData.catIndex);
      if (catIndex === draggedData.catIndex) {
        const row = element.closest(".tg-url-row");

        if (row && row !== draggedElement) {
          const rect = row.getBoundingClientRect();
          const position = clientY < rect.top + rect.height / 2 ? 'before' : 'after';
          debugLog("findDropTarget: Returning tg-url-row target, position:", position);
          return { target: row, position };
        }

        // Hovering in Tab Group area but not over a specific row
        const rows = tgUrlList.querySelectorAll(".tg-url-row:not(.dragging)");
        if (rows.length === 0) {
          // Empty Tab Group
          debugLog("findDropTarget: Empty Tab Group, returning 'inside'");
          return { target: tgUrlList, position: 'inside' };
        } else {
          // Has rows, drop at end
          const lastRow = rows[rows.length - 1];
          debugLog("findDropTarget: Tab Group has rows, dropping after last row");
          return { target: lastRow, position: 'after' };
        }
      } else {
        debugLog("findDropTarget: Category mismatch, skipping Tab Group");
      }
    }

    // Not in a Tab Group, check if hovering over Tab Group card itself
    // This allows dropping into Tab Group when hovering over the header/body but not over URL rows
    if (!tgUrlList) {
      const tgCard = element.closest(".tabgroup-card");
      if (tgCard && tgCard !== draggedElement) {
        // Find the tg-url-list inside this Tab Group
        const innerTgUrlList = tgCard.querySelector(".tg-url-list");
        if (innerTgUrlList) {
          const catIndex = parseInt(innerTgUrlList.dataset.categoryIndex || "-1", 10);
          debugLog("findDropTarget: Hovering over .tabgroup-card, catIndex:", catIndex, "draggedData.catIndex:", draggedData.catIndex);
          if (catIndex === draggedData.catIndex) {
            const rows = innerTgUrlList.querySelectorAll(".tg-url-row:not(.dragging)");
            if (rows.length === 0) {
              // Empty Tab Group
              debugLog("findDropTarget: Empty Tab Group via card, returning 'inside'");
              return { target: innerTgUrlList, position: 'inside' };
            } else {
              // Has rows, drop at end
              const lastRow = rows[rows.length - 1];
              debugLog("findDropTarget: Tab Group has rows via card, dropping after last row");
              return { target: lastRow, position: 'after' };
            }
          } else {
            debugLog("findDropTarget: Category mismatch on card, skipping");
          }
        }
      }
    }

    // Try category URL list
    if (!dropTarget) {
      const urlList = element.closest(".url-list");
      if (urlList) {
        const catIndex = parseInt(urlList.dataset.categoryIndex || "-1", 10);
        if (catIndex === draggedData.catIndex) {
          const row = element.closest(".url-row, .tabgroup-card");

          if (row && row !== draggedElement) {
            const rect = row.getBoundingClientRect();
            const position = clientY < rect.top + rect.height / 2 ? 'before' : 'after';
            return { target: row, position };
          }

          // Not hovering over a specific row - check if we should drop at start or end
          if (!row) {
            const rows = urlList.querySelectorAll(".url-row, .tabgroup-card");
            if (rows.length > 0) {
              const firstRow = rows[0];
              const lastRow = rows[rows.length - 1];

              // If hovering above first row, drop at beginning
              if (firstRow !== draggedElement) {
                const firstRect = firstRow.getBoundingClientRect();
                if (clientY < firstRect.top) {
                  return { target: firstRow, position: 'before' };
                }
              }

              // Otherwise drop at end
              if (lastRow !== draggedElement) {
                return { target: lastRow, position: 'after' };
              }
            }
          }
        }
      }
    }
  }

  // For dragging Tab Groups - only within category list
  else if (draggedData.type === "tabgroup") {
    const urlList = element.closest(".url-list");
    if (!urlList) return null;

    const catIndex = parseInt(urlList.dataset.categoryIndex || "-1", 10);
    if (catIndex !== draggedData.catIndex) return null;

    const row = element.closest(".url-row, .tabgroup-card");
    if (row && row !== draggedElement) {
      const rect = row.getBoundingClientRect();
      const position = clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      return { target: row, position };
    }
  }

  // For dragging Tab Group URLs - can drop in Tab Group list OR back to category list
  else if (draggedData.type === "tg-url") {
    // First, check if hovering over a Tab Group URL list (could be same or different Tab Group)
    const tgUrlList = element.closest(".tg-url-list");
    if (tgUrlList) {
      const catIndex = parseInt(tgUrlList.dataset.categoryIndex || "-1", 10);
      const tgIndex = parseInt(tgUrlList.dataset.tabgroupIndex || "-1", 10);

      // Allow dropping in same category (same or different Tab Group)
      if (catIndex === draggedData.catIndex) {
        const row = element.closest(".tg-url-row");

        if (row && row !== draggedElement) {
          const rect = row.getBoundingClientRect();
          const position = clientY < rect.top + rect.height / 2 ? 'before' : 'after';
          debugLog("findDropTarget: tg-url -> another tg-url-row, tgIndex:", tgIndex);
          return { target: row, position };
        }

        // Hovering in Tab Group area but not over a specific row
        const rows = tgUrlList.querySelectorAll(".tg-url-row:not(.dragging)");
        if (rows.length === 0) {
          // Empty Tab Group - allow moving here
          debugLog("findDropTarget: tg-url -> empty Tab Group, tgIndex:", tgIndex);
          return { target: tgUrlList, position: 'inside' };
        } else if (tgIndex !== draggedData.tgIndex) {
          // Different Tab Group with URLs - drop at end
          const lastRow = rows[rows.length - 1];
          debugLog("findDropTarget: tg-url -> different Tab Group, dropping after last row");
          return { target: lastRow, position: 'after' };
        }
      }
    }

    // Check if hovering over Tab Group card (for moving to different Tab Group)
    const tgCard = element.closest(".tabgroup-card");
    if (tgCard && tgCard !== draggedElement) {
      const innerTgUrlList = tgCard.querySelector(".tg-url-list");
      if (innerTgUrlList) {
        const catIndex = parseInt(innerTgUrlList.dataset.categoryIndex || "-1", 10);
        const tgIndex = parseInt(innerTgUrlList.dataset.tabgroupIndex || "-1", 10);

        if (catIndex === draggedData.catIndex && tgIndex !== draggedData.tgIndex) {
          const rows = innerTgUrlList.querySelectorAll(".tg-url-row:not(.dragging)");
          if (rows.length === 0) {
            debugLog("findDropTarget: tg-url -> empty Tab Group via card");
            return { target: innerTgUrlList, position: 'inside' };
          } else {
            const lastRow = rows[rows.length - 1];
            debugLog("findDropTarget: tg-url -> different Tab Group via card");
            return { target: lastRow, position: 'after' };
          }
        }
      }
    }

    // Allow moving back to category list
    const urlList = element.closest(".url-list");
    if (urlList) {
      const catIndex = parseInt(urlList.dataset.categoryIndex || "-1", 10);
      if (catIndex === draggedData.catIndex) {
        const row = element.closest(".url-row, .tabgroup-card");
        if (row && row !== draggedElement) {
          const rect = row.getBoundingClientRect();
          const position = clientY < rect.top + rect.height / 2 ? 'before' : 'after';
          debugLog("findDropTarget: tg-url -> category");
          return { target: row, position };
        }
      }
    }
  }  return null;
}

/**
 * Show drop zone using spacing instead of a line
 */
function showDropZone(target, position) {
  // Clear previous zones
  clearAllDropZones();

  if (position === 'inside') {
    // Dropping into empty Tab Group
    target.classList.add('drop-zone-inside');
  } else if (position === 'before') {
    target.classList.add('drop-zone-before');
  } else {
    target.classList.add('drop-zone-after');
  }
}

/**
 * Clear all drop zone indicators
 */
function clearAllDropZones() {
  document.querySelectorAll('.drop-zone-before, .drop-zone-after, .drop-zone-inside').forEach(el => {
    el.classList.remove('drop-zone-before', 'drop-zone-after', 'drop-zone-inside');
  });
}

/**
 * Handle drop
 */
function handleDrop(e, getCurrentConfig, rerender) {
  e.preventDefault();
  e.stopPropagation();

  if (!draggedData || !draggedElement) {
    clearAllDropZones();
    return;
  }

  const result = findDropTarget(e.target, e.clientY);
  if (!result) {
    clearAllDropZones();
    return;
  }

  const { target, position } = result;
  const currentConfig = getCurrentConfig();

  debugLog("Drop operation:", {
    draggedType: draggedData.type,
    targetElement: target.className,
    position,
    targetDatasets: target.dataset
  });

  try {
    // Determine if we're moving between containers
    const isCrossContainer = detectCrossContainer(target, position);

    debugLog("========== DROP OPERATION ==========");
    debugLog("Cross-container:", isCrossContainer);
    debugLog("Dragged type:", draggedData.type);
    debugLog("Target classes:", target.className);
    debugLog("Position:", position);

    let success = false;

    if (isCrossContainer) {
      // Moving between category and Tab Group
      if (draggedData.type === "url" && position === 'inside') {
        // Moving category URL into empty Tab Group
        const tgIndex = parseInt(target.dataset.tabgroupIndex || "-1", 10);
        debugLog(">>> ACTION: Moving URL into empty Tab Group, tgIndex:", tgIndex);
        success = moveUrlIntoTabGroup(currentConfig, draggedData, tgIndex, 0);
      } else if (draggedData.type === "url" && target.classList.contains("tg-url-row")) {
        // Moving category URL into Tab Group (next to another URL)
        const tgIndex = parseInt(target.dataset.tabgroupIndex || "-1", 10);
        const targetUrlIndex = parseInt(target.dataset.urlIndex || "-1", 10);
        const insertIndex = position === 'before' ? targetUrlIndex : targetUrlIndex + 1;
        debugLog(">>> ACTION: Moving URL into Tab Group, tgIndex:", tgIndex, "insertIndex:", insertIndex);
        success = moveUrlIntoTabGroup(currentConfig, draggedData, tgIndex, insertIndex);
      } else if (draggedData.type === "tg-url" && target.classList.contains("tg-url-row")) {
        // Moving Tab Group URL to different Tab Group (next to another URL)
        const targetTgIndex = parseInt(target.dataset.tabgroupIndex || "-1", 10);
        const targetUrlIndex = parseInt(target.dataset.urlIndex || "-1", 10);
        const insertIndex = position === 'before' ? targetUrlIndex : targetUrlIndex + 1;
        debugLog(">>> ACTION: Moving Tab Group URL to different Tab Group, tgIndex:", targetTgIndex, "insertIndex:", insertIndex);
        success = moveUrlBetweenTabGroups(currentConfig, draggedData, targetTgIndex, insertIndex);
      } else if (draggedData.type === "tg-url" && target.classList.contains("tg-url-list") && position === 'inside') {
        // Moving Tab Group URL to different empty Tab Group
        const targetTgIndex = parseInt(target.dataset.tabgroupIndex || "-1", 10);
        debugLog(">>> ACTION: Moving Tab Group URL to empty Tab Group, tgIndex:", targetTgIndex);
        success = moveUrlBetweenTabGroups(currentConfig, draggedData, targetTgIndex, 0);
      } else if (draggedData.type === "tg-url" && (target.classList.contains("url-row") || target.classList.contains("tabgroup-card"))) {
        // Moving Tab Group URL back to category
        debugLog(">>> ACTION: Moving Tab Group URL out to category");
        success = moveUrlOutOfTabGroup(currentConfig, draggedData, target, position === 'before');
      } else {
        console.error("!!! UNHANDLED CROSS-CONTAINER CASE !!!");
        console.error("Dragged type:", draggedData.type, "- Cannot move Tab Groups into Tab Groups!");
        console.error("Target:", target.className);
        console.error("Position:", position);
        debugWarn("This operation is not allowed.");
        success = false; // Explicitly set to false
      }
    } else {
      // Reordering within same container
      if (draggedData.type === "url" || draggedData.type === "tabgroup") {
        reorderCategoryItems(currentConfig, draggedData, target, position === 'before');
        success = true;
      } else if (draggedData.type === "tg-url") {
        reorderTabGroupUrls(currentConfig, draggedData, target, position === 'before');
        success = true;
      }
    }

    // Only save and rerender if operation succeeded
    if (success) {
      scheduleAutoSave();
      rerender();
    } else {
      debugWarn("Drop operation failed or was not executed");
    }
  } catch (error) {
    console.error("Drag and drop error:", error);
    alert("An error occurred while moving the item. Please refresh the page.");
  }

  clearAllDropZones();
}

/**
 * Detect if we're moving between containers
 */
function detectCrossContainer(target, position) {
  debugLog("detectCrossContainer check:", {
    draggedType: draggedData.type,
    targetClasses: target.className,
    position: position
  });

  if (draggedData.type === "url") {
    // URL being dragged from category
    // Check if target is inside a Tab Group
    if (target.classList.contains("tg-url-row")) {
      debugLog("Cross-container: URL -> Tab Group (next to URL)");
      return true; // Moving into Tab Group (next to another URL)
    }
    if (target.classList.contains("tg-url-list") && position === 'inside') {
      debugLog("Cross-container: URL -> empty Tab Group");
      return true; // Moving into empty Tab Group
    }
  } else if (draggedData.type === "tg-url") {
    // Tab Group URL being dragged
    // Check if moving to a different Tab Group
    if (target.classList.contains("tg-url-row")) {
      const targetTgIndex = parseInt(target.dataset.tabgroupIndex || "-1", 10);
      if (targetTgIndex !== draggedData.tgIndex) {
        debugLog("Cross-container: Tab Group URL -> different Tab Group");
        return true;
      }
    }
    if (target.classList.contains("tg-url-list")) {
      const targetTgIndex = parseInt(target.dataset.tabgroupIndex || "-1", 10);
      if (targetTgIndex !== draggedData.tgIndex) {
        debugLog("Cross-container: Tab Group URL -> different Tab Group (empty)");
        return true;
      }
    }
    // Check if target is in category list (not in a Tab Group)
    if (target.classList.contains("url-row") || target.classList.contains("tabgroup-card")) {
      debugLog("Cross-container: Tab Group URL -> category");
      return true; // Moving out of Tab Group to category
    }
  } else if (draggedData.type === "tabgroup") {
    // Tab Groups can NEVER be moved into other Tab Groups (not a cross-container operation)
    // They can only be reordered within the category
    if (target.classList.contains("tg-url-list") || target.classList.contains("tg-url-row")) {
      debugWarn("detectCrossContainer: Tab Groups cannot be nested! Rejecting cross-container detection.");
      return false; // Explicitly reject this operation
    }
  }
  debugLog("Not cross-container, same container reorder");
  return false;
}

/**
 * Reorder items within category layout
 */
function reorderCategoryItems(config, draggedData, targetElement, insertBefore) {
  const catIndex = draggedData.catIndex;
  const cat = config[catIndex];

  if (!Array.isArray(cat.layout)) return;

  const draggedLayoutIndex = draggedData.layoutIndex;
  const targetLayoutIndex = parseInt(targetElement.dataset.layoutIndex || "-1", 10);

  if (draggedLayoutIndex < 0 || targetLayoutIndex < 0) return;
  if (draggedLayoutIndex === targetLayoutIndex) return;

  // Remove from old position
  const [removed] = cat.layout.splice(draggedLayoutIndex, 1);

  // Calculate new index
  let newIndex = targetLayoutIndex;
  if (draggedLayoutIndex < targetLayoutIndex) {
    newIndex--;
  }
  if (!insertBefore) {
    newIndex++;
  }

  // Insert at new position
  cat.layout.splice(newIndex, 0, removed);
}

/**
 * Reorder Tab Group URLs
 */
function reorderTabGroupUrls(config, draggedData, targetElement, insertBefore) {
  const catIndex = draggedData.catIndex;
  const tgIndex = draggedData.tgIndex;
  const cat = config[catIndex];

  if (!Array.isArray(cat.tabGroups) || tgIndex >= cat.tabGroups.length) return;

  const tg = cat.tabGroups[tgIndex];
  if (!Array.isArray(tg.urls)) return;

  const draggedUrlIndex = draggedData.urlIndex;
  const targetUrlIndex = parseInt(targetElement.dataset.urlIndex || "-1", 10);

  if (draggedUrlIndex < 0 || targetUrlIndex < 0) return;
  if (draggedUrlIndex === targetUrlIndex) return;

  // Remove from old position
  const [removed] = tg.urls.splice(draggedUrlIndex, 1);

  // Calculate new index
  let newIndex = targetUrlIndex;
  if (draggedUrlIndex < targetUrlIndex) {
    newIndex--;
  }
  if (!insertBefore) {
    newIndex++;
  }

  // Insert at new position
  tg.urls.splice(newIndex, 0, removed);
}

/**
 * Move a category URL into a Tab Group
 * CRITICAL: Add to Tab Group BEFORE removing from category to prevent data loss
 */
function moveUrlIntoTabGroup(config, draggedData, targetTgIndex, insertIndex) {
  const catIndex = draggedData.catIndex;
  const cat = config[catIndex];

  debugLog("moveUrlIntoTabGroup called:", { catIndex, targetTgIndex, insertIndex, layoutIndex: draggedData.layoutIndex });

  if (!Array.isArray(cat.tabGroups) || targetTgIndex < 0 || targetTgIndex >= cat.tabGroups.length) {
    console.error("Invalid Tab Group index:", targetTgIndex, "tabGroups:", cat.tabGroups);
    return false;
  }

  const tg = cat.tabGroups[targetTgIndex];
  if (!tg.urls) tg.urls = [];

  // Get the URL being dragged
  const draggedLayoutIndex = draggedData.layoutIndex;
  if (draggedLayoutIndex < 0 || draggedLayoutIndex >= cat.layout.length) {
    console.error("Invalid layout index:", draggedLayoutIndex, "cat.layout.length:", cat.layout.length);
    return false;
  }

  const layoutItem = cat.layout[draggedLayoutIndex];
  if (layoutItem.kind !== 'url') {
    console.error("Layout item is not a URL:", layoutItem);
    return false;
  }

  const urlIndex = layoutItem.urlIndex;
  if (urlIndex < 0 || urlIndex >= cat.urls.length) {
    console.error("Invalid URL index:", urlIndex, "cat.urls.length:", cat.urls.length);
    return false;
  }

  const url = cat.urls[urlIndex];
  debugLog("Moving URL into Tab Group:", url, "insertIndex:", insertIndex);

  // Validate insertIndex - default to end if invalid or not provided
  if (typeof insertIndex !== 'number' || insertIndex < 0 || insertIndex > tg.urls.length) {
    debugLog("Invalid insertIndex, using end of list. Was:", insertIndex, "Using:", tg.urls.length);
    insertIndex = tg.urls.length;
  }

  try {
    // STEP 1: Add to Tab Group FIRST (prevents data loss)
    tg.urls.splice(insertIndex, 0, url);
    debugLog("✓ Added to Tab Group. New tg.urls.length:", tg.urls.length);

    // STEP 2: Remove from category URLs (only after successful add)
    cat.urls.splice(urlIndex, 1);
    debugLog("✓ Removed from category URLs. New cat.urls.length:", cat.urls.length);

    // STEP 3: Remove from layout
    cat.layout.splice(draggedLayoutIndex, 1);
    debugLog("✓ Removed from category layout");

    // STEP 4: Update layout indices for URLs after the removed one
    for (let i = 0; i < cat.layout.length; i++) {
      if (cat.layout[i].kind === 'url' && cat.layout[i].urlIndex > urlIndex) {
        cat.layout[i].urlIndex--;
      }
    }
    debugLog("✓ Updated layout indices");

    debugLog("✓✓✓ Successfully moved URL into Tab Group");
    return true;
  } catch (error) {
    console.error("ERROR in moveUrlIntoTabGroup:", error);
    // Try to rollback if possible
    alert("An error occurred while moving the URL. Please refresh the page.");
    return false;
  }
}

/**
 * Move a Tab Group URL back to category URLs
 * CRITICAL: Add to category BEFORE removing from Tab Group to prevent data loss
 */
function moveUrlOutOfTabGroup(config, draggedData, targetElement, insertBefore) {
  const catIndex = draggedData.catIndex;
  const tgIndex = draggedData.tgIndex;
  const cat = config[catIndex];

  debugLog("moveUrlOutOfTabGroup called:", { catIndex, tgIndex, urlIndex: draggedData.urlIndex });

  if (!Array.isArray(cat.tabGroups) || tgIndex < 0 || tgIndex >= cat.tabGroups.length) {
    console.error("Invalid Tab Group index:", tgIndex, "tabGroups:", cat.tabGroups);
    return false;
  }

  const tg = cat.tabGroups[tgIndex];
  if (!Array.isArray(tg.urls)) {
    console.error("Tab Group has no URLs array");
    return false;
  }

  const draggedUrlIndex = draggedData.urlIndex;
  if (draggedUrlIndex < 0 || draggedUrlIndex >= tg.urls.length) {
    console.error("Invalid URL index in Tab Group:", draggedUrlIndex, "tg.urls.length:", tg.urls.length);
    return false;
  }

  // Get the URL being dragged
  const url = tg.urls[draggedUrlIndex];
  debugLog("Moving URL from Tab Group:", url);

  // Ensure category has required arrays
  if (!Array.isArray(cat.urls)) {
    cat.urls = [];
  }
  if (!Array.isArray(cat.layout)) {
    cat.layout = [];
  }

  // Determine where to insert in category
  let insertIndex = cat.urls.length; // Default: end of list
  let layoutInsertIndex = cat.layout.length; // Default: end of layout

  // If dropping on a specific element, find its position
  if (targetElement.classList.contains('url-row')) {
    const targetUrlIndex = parseInt(targetElement.dataset.urlIndex || "-1", 10);
    const targetLayoutIndex = parseInt(targetElement.dataset.layoutIndex || "-1", 10);

    if (targetLayoutIndex >= 0 && targetUrlIndex >= 0) {
      layoutInsertIndex = insertBefore ? targetLayoutIndex : targetLayoutIndex + 1;
      insertIndex = insertBefore ? targetUrlIndex : targetUrlIndex + 1;
    }
  } else if (targetElement.classList.contains('tabgroup-card')) {
    const targetLayoutIndex = parseInt(targetElement.dataset.layoutIndex || "-1", 10);

    if (targetLayoutIndex >= 0) {
      layoutInsertIndex = insertBefore ? targetLayoutIndex : targetLayoutIndex + 1;

      // Count URLs before this layout position
      insertIndex = 0;
      const limitIndex = insertBefore ? targetLayoutIndex : targetLayoutIndex + 1;
      for (let i = 0; i < limitIndex && i < cat.layout.length; i++) {
        if (cat.layout[i].kind === 'url') {
          insertIndex++;
        }
      }
    }
  }

  debugLog("Inserting at:", { insertIndex, layoutInsertIndex });

  try {
    // STEP 1: Add to category URLs FIRST (prevents data loss)
    cat.urls.splice(insertIndex, 0, url);
    debugLog("✓ Added to category URLs. New cat.urls.length:", cat.urls.length);

    // STEP 2: Add to layout (only after successful add to URLs)
    const newLayoutItem = {
      kind: 'url',
      urlIndex: insertIndex
    };
    cat.layout.splice(layoutInsertIndex, 0, newLayoutItem);
    debugLog("✓ Added to category layout");

    // STEP 3: Update layout indices for URLs after the inserted one
    for (let i = 0; i < cat.layout.length; i++) {
      if (i !== layoutInsertIndex && cat.layout[i].kind === 'url' && cat.layout[i].urlIndex >= insertIndex) {
        cat.layout[i].urlIndex++;
      }
    }
    debugLog("✓ Updated layout indices");

    // STEP 4: Remove from Tab Group (only after everything above succeeded)
    tg.urls.splice(draggedUrlIndex, 1);
    debugLog("✓ Removed from Tab Group. New tg.urls.length:", tg.urls.length);

    debugLog("✓✓✓ Successfully moved URL out of Tab Group");
    return true;
  } catch (error) {
    console.error("ERROR in moveUrlOutOfTabGroup:", error);
    // Try to rollback if possible
    alert("An error occurred while moving the URL. Please refresh the page.");
    return false;
  }
}

/**
 * Move a URL from one Tab Group to another Tab Group
 * CRITICAL: Add to target Tab Group BEFORE removing from source Tab Group to prevent data loss
 */
function moveUrlBetweenTabGroups(config, draggedData, targetTgIndex, insertIndex) {
  const catIndex = draggedData.catIndex;
  const sourceTgIndex = draggedData.tgIndex;
  const cat = config[catIndex];

  debugLog("moveUrlBetweenTabGroups called:", {
    catIndex,
    sourceTgIndex,
    targetTgIndex,
    insertIndex,
    urlIndex: draggedData.urlIndex
  });

  // Validate source Tab Group
  if (!Array.isArray(cat.tabGroups) || sourceTgIndex < 0 || sourceTgIndex >= cat.tabGroups.length) {
    console.error("Invalid source Tab Group index:", sourceTgIndex);
    return false;
  }

  const sourceTg = cat.tabGroups[sourceTgIndex];
  if (!Array.isArray(sourceTg.urls)) {
    console.error("Source Tab Group has no URLs array");
    return false;
  }

  // Validate target Tab Group
  if (targetTgIndex < 0 || targetTgIndex >= cat.tabGroups.length) {
    console.error("Invalid target Tab Group index:", targetTgIndex);
    return false;
  }

  const targetTg = cat.tabGroups[targetTgIndex];
  if (!targetTg.urls) targetTg.urls = [];

  // Validate URL index
  const draggedUrlIndex = draggedData.urlIndex;
  if (draggedUrlIndex < 0 || draggedUrlIndex >= sourceTg.urls.length) {
    console.error("Invalid URL index:", draggedUrlIndex, "sourceTg.urls.length:", sourceTg.urls.length);
    return false;
  }

  // Get the URL being moved
  const url = sourceTg.urls[draggedUrlIndex];
  debugLog("Moving URL between Tab Groups:", url);

  // Validate insertIndex
  if (typeof insertIndex !== 'number' || insertIndex < 0 || insertIndex > targetTg.urls.length) {
    debugLog("Invalid insertIndex, using end of list. Was:", insertIndex, "Using:", targetTg.urls.length);
    insertIndex = targetTg.urls.length;
  }

  try {
    // STEP 1: Add to target Tab Group FIRST (prevents data loss)
    targetTg.urls.splice(insertIndex, 0, url);
    debugLog("✓ Added to target Tab Group. New targetTg.urls.length:", targetTg.urls.length);

    // STEP 2: Remove from source Tab Group (only after successful add)
    sourceTg.urls.splice(draggedUrlIndex, 1);
    debugLog("✓ Removed from source Tab Group. New sourceTg.urls.length:", sourceTg.urls.length);

    debugLog("✓✓✓ Successfully moved URL between Tab Groups");
    return true;
  } catch (error) {
    console.error("ERROR in moveUrlBetweenTabGroups:", error);
    alert("An error occurred while moving the URL. Please refresh the page.");
    return false;
  }
}