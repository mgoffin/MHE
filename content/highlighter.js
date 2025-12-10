// highlighter.js
// DOM highlighting logic for IOC elements

import { detectIocType, getTooltipText } from './ioc-detector.js';
import { getColorForType, updateThemeInfo } from './theme-utils.js';
import { debugLog, debugWarn } from '../lib/debug-logger.js';
import { highlightWithReconstruction } from './cross-boundary-highlighter.js';

const HIGHLIGHT_CLASS = "mh-ioc-highlight";
const CROSS_BOUNDARY_WRAPPER_CLASS = "mh-ioc-cross-boundary-wrapper";

let customPatterns = [];
let detectedIocs = []; // Track all detected IOCs for sidebar

/**
 * Get all detected IOCs
 * @returns {Array} Array of detected IOC objects
 */
export function getDetectedIocs() {
  return detectedIocs;
}

/**
 * Set the custom IOC patterns
 * @param {Array} patterns - Array of custom IOC patterns
 */
export function setCustomPatterns(patterns) {
  customPatterns = Array.isArray(patterns) ? patterns : [];
}

/**
 * Highlight IOCs in a single text node
 * @param {Node} node - Text node to highlight
 */
function highlightTextNode(node) {
  const text = node.nodeValue;
  if (!text || !text.trim()) return;

  // Enhanced tokenization that handles special cases:
  // 1. Registry keys (can contain spaces): HKLM\Software\Microsoft\Windows NT\...
  // 2. Regular tokens (split on whitespace)
  const interesting = [];

  // First, find registry keys (they can contain spaces)
  const regKeyRegex = /\b(HKEY_[A-Z_]+|HKLM|HKCU|HKCR|HKU|HKCC)\\[^\n\r]+?(?=\s|$)/gi;
  let regMatch;
  const regKeyRanges = [];

  while ((regMatch = regKeyRegex.exec(text)) !== null) {
    const start = regMatch.index;
    const end = start + regMatch[0].length;
    regKeyRanges.push({ start, end, token: regMatch[0] });
  }

  // Then tokenize the rest normally, skipping registry key ranges
  const tokenRegex = /[^\s"'<>]+/g;
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    const token = match[0];
    const start = match.index;
    const end = start + token.length;

    // Skip if this token is inside a registry key range
    const insideRegKey = regKeyRanges.some(rk => start >= rk.start && end <= rk.end);
    if (insideRegKey) continue;

    const info = detectIocType(token, customPatterns);
    if (info) {
      interesting.push({ start, end, token, info });
    }
  }

  // Add registry keys to interesting list
  for (const rk of regKeyRanges) {
    const info = detectIocType(rk.token, customPatterns);
    if (info) {
      interesting.push({ start: rk.start, end: rk.end, token: rk.token, info });
    }
  }

  // Sort by start position
  interesting.sort((a, b) => a.start - b.start);

  if (!interesting.length) return;

  console.log("[MH highlighter] Found IOCs in text node:", interesting.length, "IOCs");

  const frag = document.createDocumentFragment();
  let lastIndex = 0;

  for (const item of interesting) {
    const { start, end, info } = item;

    if (start > lastIndex) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex, start)));
    }

    const span = document.createElement("span");
    span.textContent = text.slice(start, end);
    span.className = HIGHLIGHT_CLASS;

    // Use color from pattern match (fallback to gray if not provided)
    const bgColor = info.color || "#dddddd";

    span.style.backgroundColor = bgColor;
    span.style.borderRadius = "2px";
    span.style.padding = "0 2px";

    span.title = getTooltipText(info);
    span.dataset.mhIocType = info.type;
    span.dataset.mhIocIndex = detectedIocs.length; // Store index for navigation

    // Add to detected IOCs list
    detectedIocs.push({
      type: info.type,
      value: text.slice(start, end),
      color: info.color || "#dddddd", // Include highlight color
      element: span // Keep reference for scrolling
    });

    frag.appendChild(span);
    lastIndex = end;
  }

  if (lastIndex < text.length) {
    frag.appendChild(document.createTextNode(text.slice(lastIndex)));
  }

  if (node.parentNode) {
    node.parentNode.replaceChild(frag, node);
  }
}

/**
 * Highlight IOCs in a subtree
 * @param {Node} root - Root node to start from
 */
function highlightInSubtree(root) {
  if (!root || !root.ownerDocument) return;

  console.log("[MH highlighter] highlightInSubtree called for:", root.nodeName);

  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) {
          return NodeFilter.FILTER_REJECT;
        }
        const parent = node.parentNode;
        if (!parent) return NodeFilter.FILTER_REJECT;

        const tag = parent.nodeName;
        if (
          tag === "SCRIPT" ||
          tag === "STYLE" ||
          tag === "NOSCRIPT" ||
          tag === "TEXTAREA" ||
          tag === "INPUT"
        ) {
          return NodeFilter.FILTER_REJECT;
        }

        if (parent.closest && parent.closest("." + HIGHLIGHT_CLASS)) {
          return NodeFilter.FILTER_REJECT;
        }

        return NodeFilter.FILTER_ACCEPT;
      }
    },
    false
  );

  // Collect all nodes first so replacing them doesn't confuse the walker
  const nodesToProcess = [];
  let node;
  while ((node = walker.nextNode())) {
    nodesToProcess.push(node);
  }

  console.log("[MH highlighter] Found", nodesToProcess.length, "text nodes to process");

  for (const textNode of nodesToProcess) {
    highlightTextNode(textNode);
  }
}

/**
 * Highlight all IOCs on the page
 * @param {boolean} forceFull - Whether to remove existing highlights first
 */
export function highlightAll(forceFull = false) {
  console.log("[MH highlighter] highlightAll called, forceFull:", forceFull);
  updateThemeInfo();

  if (forceFull) {
    removeAllHighlights();
  }

  // Clear detected IOCs list when re-highlighting
  detectedIocs = [];

  console.log("[MH highlighter] Starting cross-boundary highlighting on document.body");

  // Use the new cross-boundary highlighter for better IOC detection
  highlightWithReconstruction(document.body, customPatterns, detectedIocs);

  console.log("[MH highlighter] Highlighting complete");
  console.log("[MH highlighter] Total IOCs detected:", detectedIocs.length);

  // Notify background script of IOC update
  notifyIocUpdate();
}

/**
 * Remove all highlight spans
 */
export function removeAllHighlights() {
  // Remove both regular highlights and cross-boundary wrappers
  const regularHighlights = document.querySelectorAll("span." + HIGHLIGHT_CLASS + ":not(." + CROSS_BOUNDARY_WRAPPER_CLASS + ")");
  regularHighlights.forEach((span) => {
    if (span.parentNode) {
      span.replaceWith(span.textContent);
    }
  });

  // Remove cross-boundary wrappers (unwrap their contents)
  const crossBoundaryWrappers = document.querySelectorAll("span." + CROSS_BOUNDARY_WRAPPER_CLASS);
  crossBoundaryWrappers.forEach((wrapper) => {
    if (wrapper.parentNode) {
      // Move all children out of the wrapper
      while (wrapper.firstChild) {
        wrapper.parentNode.insertBefore(wrapper.firstChild, wrapper);
      }
      wrapper.remove();
    }
  });

  // Clear detected IOCs when removing highlights
  detectedIocs = [];
  notifyIocUpdate();
}

/**
 * Notify background script of IOC update
 */
function notifyIocUpdate() {
  // Send simplified IOC data (without element references for JSON serialization)
  const iocData = detectedIocs.map(ioc => ({
    type: ioc.type,
    value: ioc.value,
    color: ioc.color // Include highlight color for sidebar
  }));

  chrome.runtime.sendMessage({
    type: 'iocUpdate',
    iocs: iocData,
    count: iocData.length
  }).catch(err => {
    // Ignore errors if background script isn't ready
    console.log("[MH highlighter] Could not notify background:", err.message);
  });
}

/**
 * Create and start a mutation observer for dynamic content
 * @returns {MutationObserver}
 */
export function createObserver() {
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList") {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            // Use cross-boundary highlighting for added elements
            highlightWithReconstruction(node, customPatterns, detectedIocs);
            notifyIocUpdate();
          }
        });
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  console.log("[MH content] MutationObserver started with cross-boundary support");
  return observer;
}

/**
 * Scroll to a specific IOC element
 * @param {number} index - Index of the IOC in detectedIocs array
 */
export function scrollToIoc(index) {
  if (index < 0 || index >= detectedIocs.length) {
    console.warn("[MH highlighter] Invalid IOC index:", index);
    return;
  }

  const ioc = detectedIocs[index];
  if (!ioc.element || !document.body.contains(ioc.element)) {
    console.warn("[MH highlighter] IOC element not found in DOM");
    return;
  }

  // Scroll to element
  ioc.element.scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  });

  // Flash highlight effect
  const originalBg = ioc.element.style.backgroundColor;
  ioc.element.style.transition = 'background-color 0.3s';
  ioc.element.style.backgroundColor = '#ffeb3b';

  setTimeout(() => {
    ioc.element.style.backgroundColor = originalBg;
    setTimeout(() => {
      ioc.element.style.transition = '';
    }, 300);
  }, 600);
}

// Listen for scroll requests from sidebar
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'scrollToIoc') {
    scrollToIoc(message.index);
    sendResponse({ success: true });
  }
});

/**
 * Auto-select highlighted IOC text when right-clicked
 * This allows the context menu to show up without manual text selection
 */
document.addEventListener('contextmenu', (event) => {
  // Check if the right-click target is a highlighted IOC
  const target = event.target;

  if (target && target.classList && target.classList.contains(HIGHLIGHT_CLASS)) {
    // Select the text content of the highlighted element
    const selection = window.getSelection();
    const range = document.createRange();

    try {
      range.selectNodeContents(target);
      selection.removeAllRanges();
      selection.addRange(range);

      console.log("[MH highlighter] Auto-selected IOC:", target.textContent);
    } catch (error) {
      console.warn("[MH highlighter] Failed to auto-select IOC:", error);
    }
  }
}, true); // Use capture phase to ensure we catch it before other handlers
