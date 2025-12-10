// Side panel controller for displaying detected IOCs

// Import debug logger
import { debugLog, debugWarn, initDebugLogging } from '../lib/debug-logger.js';
import { getSettings } from '../lib/storage-utils.js';

let currentIocs = [];
let categories = []; // Store categories for context menu
let currentTabId = null; // Track the current tab being displayed
let isLocked = false; // Track if sidebar is locked to specific tab
let lockedTabId = null; // The tab ID when locked
let copyMode = 'asis'; // Copy mode: 'asis', 'defanged', 'fanged'

/**
 * Calculate brightness of a color to determine if text should be dark or light
 * @param {string} color - Hex color code (e.g., "#ff0000")
 * @returns {number} Brightness value (0-255)
 */
function getBrightness(color) {
  // Convert hex to RGB
  const hex = color.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);

  // Calculate perceived brightness using YIQ formula
  return (r * 299 + g * 587 + b * 114) / 1000;
}

// Initialize debug logging
(async () => {
  const settings = await getSettings();
  await initDebugLogging(settings);

  // Apply dark mode if enabled
  if (settings.darkModeEnabled) {
    document.body.classList.add('dark-mode');
  }
})();

// Initialize side panel
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  loadCategories();
  requestIocData();
  setupTabChangeListeners();
});

// Set up event listeners
function setupEventListeners() {
  // Lock/Unlock button
  document.getElementById('lockBtn').addEventListener('click', toggleLock);

  // Copy mode button
  document.getElementById('copyModeBtn').addEventListener('click', cycleCopyMode);

  // Copy button
  document.getElementById('copyBtn').addEventListener('click', copyToClipboard);

  // Listen for IOC updates from background script
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'updateIocs') {
      if (isLocked) {
        // If locked, only update if the message is for the locked tab
        if (message.tabId === lockedTabId) {
          updateIocDisplay(message.iocs);
        }
      } else {
        // If unlocked, only update if this is for the currently displayed tab
        if (message.tabId === currentTabId) {
          updateIocDisplay(message.iocs);
        }
      }
      sendResponse({ success: true });
    }
  });
}

// Toggle lock/unlock state
function toggleLock() {
  isLocked = !isLocked;

  const lockBtn = document.getElementById('lockBtn');
  const lockedIcon = `
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2zm3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/>
    </svg>
  `;

  const unlockedIcon = `
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M11 1a2 2 0 0 0-2 2v4a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5V3a3 3 0 0 1 6 0v4a.5.5 0 0 1-1 0V3a2 2 0 0 0-2-2z"/>
    </svg>
  `;

  if (isLocked) {
    // Lock the sidebar to current tab
    lockedTabId = currentTabId;
    lockBtn.classList.remove('lock-unlocked');
    lockBtn.classList.add('lock-locked');
    lockBtn.innerHTML = lockedIcon;
    lockBtn.title = 'Locked: Frozen on this tab (click to unlock)';
    console.log('[Sidebar] Locked to tab:', lockedTabId);
  } else {
    // Unlock and immediately update to current active tab
    lockBtn.classList.remove('lock-locked');
    lockBtn.classList.add('lock-unlocked');
    lockBtn.innerHTML = unlockedIcon;
    lockBtn.title = 'Unlocked: Auto-update with active tab (click to lock)';
    lockedTabId = null;
    console.log('[Sidebar] Unlocked, updating to active tab');

    // Immediately request data for the currently active tab
    requestIocData();
  }
}

// Cycle through copy modes: asis -> defanged -> fanged -> asis
function cycleCopyMode() {
  const copyModeBtn = document.getElementById('copyModeBtn');

  const bracketIcon = `
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <text x="2" y="12" font-family="monospace" font-size="12" font-weight="bold">[ ]</text>
    </svg>
  `;

  // Cycle to next mode
  if (copyMode === 'asis') {
    copyMode = 'defanged';
    copyModeBtn.classList.remove('copy-mode-asis');
    copyModeBtn.classList.add('copy-mode-defanged');
    copyModeBtn.title = 'defanged copying';
    console.log('[Sidebar] Copy mode: defanged');
  } else if (copyMode === 'defanged') {
    copyMode = 'fanged';
    copyModeBtn.classList.remove('copy-mode-defanged');
    copyModeBtn.classList.add('copy-mode-fanged');
    copyModeBtn.title = 'fanged copying';
    console.log('[Sidebar] Copy mode: fanged');
  } else {
    copyMode = 'asis';
    copyModeBtn.classList.remove('copy-mode-fanged');
    copyModeBtn.classList.add('copy-mode-asis');
    copyModeBtn.title = 'as-is copying';
    console.log('[Sidebar] Copy mode: as-is');
  }

  // Keep the same icon for all modes
  copyModeBtn.innerHTML = bracketIcon;
}

// Set up tab change listeners
function setupTabChangeListeners() {
  // Listen for tab activation (user switches tabs)
  chrome.tabs.onActivated.addListener((activeInfo) => {
    if (isLocked) {
      console.log('[Sidebar] Tab activated but sidebar is locked');
      return; // Don't update if locked
    }
    console.log('[Sidebar] Tab activated:', activeInfo.tabId);
    currentTabId = activeInfo.tabId;
    requestIocData();
  });

  // Listen for tab updates (page navigation, reload, etc.)
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (isLocked) {
      // If locked, only update if the locked tab itself is updated
      if (tabId === lockedTabId && changeInfo.status === 'complete') {
        console.log('[Sidebar] Locked tab updated:', tabId);
        requestIocData();
      }
      return;
    }

    // Only update if this is the current tab and the page has loaded
    if (tabId === currentTabId && changeInfo.status === 'complete') {
      console.log('[Sidebar] Current tab updated:', tabId);
      requestIocData();
    }
  });

  // Listen for window focus changes (user switches windows)
  chrome.windows.onFocusChanged.addListener((windowId) => {
    if (isLocked) {
      console.log('[Sidebar] Window focus changed but sidebar is locked');
      return; // Don't update if locked
    }
    if (windowId !== chrome.windows.WINDOW_ID_NONE) {
      console.log('[Sidebar] Window focus changed:', windowId);
      requestIocData();
    }
  });
}

// Load categories for context menu
async function loadCategories() {
  try {
    const result = await chrome.storage.sync.get('huntConfig');
    const config = result.huntConfig || [];

    // Filter to usable categories (have URLs)
    categories = config
      .map((item, idx) => ({ ...item, __index: idx }))
      .filter(item =>
        item &&
        typeof item.category === 'string' &&
        Array.isArray(item.urls) &&
        item.urls.length > 0
      );

    console.log('[Sidebar] Loaded categories:', categories.map(c => c.category));
  } catch (error) {
    console.error('[Sidebar] Error loading categories:', error);
    categories = [];
  }
}// Request IOC data for the current active tab
async function requestIocData() {
  try {
    let tabIdToQuery;

    if (isLocked && lockedTabId) {
      // If locked, use the locked tab ID
      tabIdToQuery = lockedTabId;
      console.log('[Sidebar] Requesting IOCs for locked tab:', tabIdToQuery);
    } else {
      // If unlocked, use the currently active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab?.id) {
        showEmptyState();
        currentTabId = null;
        return;
      }

      // Update current tab ID
      currentTabId = tab.id;
      tabIdToQuery = currentTabId;
      console.log('[Sidebar] Requesting IOCs for active tab:', tabIdToQuery);
    }

    // Request IOCs from background script
    chrome.runtime.sendMessage(
      { type: 'getIocs', tabId: tabIdToQuery },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error('[Sidebar] Error requesting IOCs:', chrome.runtime.lastError);
          showEmptyState();
          return;
        }

        if (response?.iocs) {
          updateIocDisplay(response.iocs);
        } else {
          showEmptyState();
        }
      }
    );
  } catch (error) {
    console.error('[Sidebar] Error requesting IOC data:', error);
    showEmptyState();
  }
}

// Update the IOC display
function updateIocDisplay(iocs) {
  currentIocs = iocs || [];

  const tableBody = document.getElementById('iocTableBody');
  const countElem = document.getElementById('iocCount');
  const emptyState = document.getElementById('emptyState');
  const tableContainer = document.querySelector('.table-container');

  // Update count
  const count = currentIocs.length;
  countElem.textContent = `${count} IOC${count !== 1 ? 's' : ''} found`;

  // Show/hide empty state
  if (count === 0) {
    showEmptyState();
    return;
  }

  emptyState.classList.remove('visible');
  tableContainer.style.display = 'block';

  // Clear existing rows
  tableBody.innerHTML = '';

  // Add IOC rows
  currentIocs.forEach((ioc, index) => {
    const row = document.createElement('tr');
    row.dataset.index = index;

    // Type cell
    const typeCell = document.createElement('td');
    const typeBadge = document.createElement('span');
    typeBadge.className = `ioc-type ${ioc.type}`;
    typeBadge.textContent = ioc.type;

    // Use the actual highlight color from the IOC
    if (ioc.color) {
      typeBadge.style.backgroundColor = ioc.color;
      // Determine text color based on background brightness
      const brightness = getBrightness(ioc.color);
      typeBadge.style.color = brightness > 128 ? '#000000' : '#ffffff';
    }

    typeCell.appendChild(typeBadge);

    // Value cell
    const valueCell = document.createElement('td');
    valueCell.textContent = ioc.value;
    valueCell.title = ioc.value; // Show full value on hover

    row.appendChild(typeCell);
    row.appendChild(valueCell);

    // Click to scroll to IOC (Phase 4 feature)
    row.addEventListener('click', () => scrollToIoc(ioc, index));

    // Right-click to show hunt context menu
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showContextMenu(e, ioc);
    });

    tableBody.appendChild(row);
  });
}// Show empty state
function showEmptyState() {
  document.getElementById('emptyState').classList.add('visible');
  document.querySelector('.table-container').style.display = 'none';
  document.getElementById('iocCount').textContent = '0 IOCs found';
}

// Copy all IOCs to clipboard as CSV
async function copyToClipboard() {
  if (currentIocs.length === 0) {
    return;
  }

  try {
    // Generate CSV
    const csv = generateCsv(currentIocs);

    // Copy to clipboard
    await navigator.clipboard.writeText(csv);

    // Visual feedback
    const copyBtn = document.getElementById('copyBtn');
    copyBtn.classList.add('success');
    copyBtn.title = 'Copied!';

    // Change icon to checkmark temporarily
    const originalIcon = copyBtn.innerHTML;
    copyBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z"/>
      </svg>
    `;

    setTimeout(() => {
      copyBtn.classList.remove('success');
      copyBtn.title = 'Copy all IOCs as CSV';
      copyBtn.innerHTML = originalIcon;
    }, 2000);
  } catch (error) {
    console.error('Failed to copy to clipboard:', error);
  }
}

// Generate CSV from IOC data
function generateCsv(iocs) {
  // CSV header
  let csv = 'type,value\n';

  // Add each IOC
  iocs.forEach(ioc => {
    // Apply copy mode transformation
    let value = ioc.value;

    if (copyMode === 'defanged') {
      value = defangValue(value);
    } else if (copyMode === 'fanged') {
      value = fangValue(value);
    }
    // If copyMode === 'asis', leave value unchanged

    // Escape values that contain commas or quotes
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      value = `"${value.replace(/"/g, '""')}"`;
    }

    csv += `${ioc.type},${value}\n`;
  });

  return csv;
}

// Defang a value for safe handling
function defangValue(value) {
  let defanged = value;

  // Step 1: Defang protocol (http/https → hxxp/hxxps)
  // Only defang if not already hxxp/hxxps
  defanged = defanged.replace(/https?:\/\//gi, (match) => {
    // Check if already defanged (hxxp)
    if (/hxxps?:\/\//i.test(match)) {
      return match; // Already defanged, keep as-is
    }
    return match.toLowerCase().replace('http', 'hxxp');
  });

  // Step 2: Defang :// (protocol separator)
  // Only defang if not already [://]
  // Look for :// that's NOT already bracketed
  defanged = defanged.replace(/(?<!\[):\/\/(?!\])/g, '[://]');

  // Step 3: Defang dots (. → [.])
  // Only defang if not already [.]
  // Look for dots that are NOT already bracketed
  defanged = defanged.replace(/(?<!\[)\.(?!\])/g, '[.]');

  // Step 4: Defang @ in emails (@ → [@])
  // Only defang if not already [@]
  // Look for @ that's NOT already bracketed
  defanged = defanged.replace(/(?<!\[)@(?!\])/g, '[@]');

  // Log if there was partial defanging detected
  if (value !== defanged && (value.includes('[.]') || value.includes('[@]') || value.includes('[://]') || /hxxps?:\/\//i.test(value))) {
    console.log('[Sidebar] Partial defanging applied:', value, '→', defanged);
  }

  return defanged;
}

// Fang (refang) a value that may be defanged
function fangValue(value) {
  let fanged = value;

  // Refang hxxp/hxxps back to http/https
  fanged = fanged.replace(/hxxps?:\/\//gi, (match) => {
    return match.toLowerCase().replace('hxxp', 'http');
  });

  // Refang bracketed elements
  fanged = fanged.replace(/\[\.\]/g, '.');
  fanged = fanged.replace(/\[@\]/g, '@');
  fanged = fanged.replace(/\[:\/\/\]/g, '://');
  fanged = fanged.replace(/\[:\]/g, ':');

  // Handle other common defang patterns
  fanged = fanged.replace(/\[dot\]/gi, '.');
  fanged = fanged.replace(/\[at\]/gi, '@');

  return fanged;
}

// Scroll to IOC on page (Phase 4 feature)
async function scrollToIoc(ioc, index) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id) {
      return;
    }

    // Send message to content script to scroll to this IOC
    chrome.tabs.sendMessage(
      tab.id,
      {
        type: 'scrollToIoc',
        index: index,
        value: ioc.value
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error scrolling to IOC:', chrome.runtime.lastError);
        }
      }
    );
  } catch (error) {
    console.error('Error scrolling to IOC:', error);
  }
}

// Show context menu for hunting IOC
function showContextMenu(event, ioc) {
  // Remove any existing context menu
  removeContextMenu();

  if (categories.length === 0) {
    console.warn('[Sidebar] No categories available for hunting');
    return;
  }

  // Create context menu
  const menu = document.createElement('div');
  menu.id = 'ioc-context-menu';
  menu.className = 'context-menu';

  // Add header
  const header = document.createElement('div');
  header.className = 'context-menu-header';
  header.textContent = `Hunt "${truncateText(ioc.value, 30)}"`;
  menu.appendChild(header);

  // Add divider
  const divider = document.createElement('div');
  divider.className = 'context-menu-divider';
  menu.appendChild(divider);

  // Add category items
  categories.forEach(category => {
    const item = document.createElement('div');
    item.className = 'context-menu-item';
    item.textContent = category.category;
    item.addEventListener('click', () => {
      executeHunt(category, ioc.value);
      removeContextMenu();
    });
    menu.appendChild(item);
  });

  // Position menu at cursor
  menu.style.left = `${event.pageX}px`;
  menu.style.top = `${event.pageY}px`;

  document.body.appendChild(menu);

  // Close menu on click outside
  setTimeout(() => {
    document.addEventListener('click', removeContextMenu, { once: true });
  }, 0);
}

// Remove context menu
function removeContextMenu() {
  const menu = document.getElementById('ioc-context-menu');
  if (menu) {
    menu.remove();
  }
}

// Execute hunt with selected category and IOC value
async function executeHunt(category, tokenValue) {
  try {
    console.log('[Sidebar] Executing hunt:', category.category, 'with value:', tokenValue);

    // Send hunt request to background script
    chrome.runtime.sendMessage({
      type: 'popup-hunt',
      categoryName: category.category,
      tokenValue: tokenValue,
      tabGroupName: 'Hunting!',
      dontGroupCategoryUrls: false
    });

    console.log('[Sidebar] Hunt executed successfully');
  } catch (error) {
    console.error('[Sidebar] Error executing hunt:', error);
  }
}

// Truncate text for display
function truncateText(text, maxLength) {
  if (text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength - 3) + '...';
}
