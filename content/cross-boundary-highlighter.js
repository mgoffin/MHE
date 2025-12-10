// cross-boundary-highlighter.js
// Advanced highlighting that works across DOM element boundaries
// Solves the problem where HTML splits IOCs like: <span>HKCU\Software\</span>Microsoft\Windows

import { reconstructText, findSpanningSegments, extractTextFromSpans, isCrossBoundaryMatch } from './text-reconstructor.js';
import { detectIocType, getTooltipText } from './ioc-detector.js';
import { debugLog, debugWarn } from '../lib/debug-logger.js';

const HIGHLIGHT_CLASS = "mh-ioc-highlight";
const CROSS_BOUNDARY_WRAPPER_CLASS = "mh-ioc-cross-boundary-wrapper";

/**
 * Tokenize reconstructed text and find IOC matches
 * @param {string} text - Reconstructed text
 * @param {Array} customPatterns - Array of custom IOC patterns
 * @returns {Array<{start: number, end: number, token: string, info: Object}>}
 */
function findIocMatches(text, customPatterns) {
  const matches = [];

  // Enhanced tokenization that handles special cases:
  // 1. Registry keys (can contain spaces): HKLM\Software\Microsoft\Windows NT\...
  // 2. URLs (complete with paths)
  // 3. Email addresses
  // 4. File paths
  // 5. Regular tokens (split on whitespace)

  // First, find registry keys (they can contain spaces and span elements)
  const regKeyRegex = /\b(HKEY_[A-Z_]+|HKLM|HKCU|HKCR|HKU|HKCC)\\[^\n\r<>"']+?(?=\s{2,}|$|\n|\r|<)/gi;
  let regMatch;
  const regKeyRanges = [];

  while ((regMatch = regKeyRegex.exec(text)) !== null) {
    const start = regMatch.index;
    const end = start + regMatch[0].length;
    const token = regMatch[0].trim(); // Trim trailing whitespace

    debugLog('[Cross-Boundary] Found potential registry key:', token);

    const info = detectIocType(token, customPatterns);
    if (info && info.type === 'registry') {
      regKeyRanges.push({ start, end: start + token.length, token, info });
      matches.push({ start, end: start + token.length, token, info });
    }
  }

  // Find URLs (they can be long and span elements)
  const urlRegex = /https?:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(\:[0-9]+)?(\/[^\s'"<>]*)?/gi;
  let urlMatch;

  while ((urlMatch = urlRegex.exec(text)) !== null) {
    const start = urlMatch.index;
    const end = start + urlMatch[0].length;
    const token = urlMatch[0];

    // Skip if inside a registry key
    const insideRegKey = regKeyRanges.some(rk => start >= rk.start && end <= rk.end);
    if (insideRegKey) continue;

    debugLog('[Cross-Boundary] Found potential URL:', token);

    const info = detectIocType(token, customPatterns);
    if (info) {
      matches.push({ start, end, token, info });
    }
  }

  // Then tokenize the rest normally, skipping registry key and URL ranges
  const tokenRegex = /[^\s"'<>]+/g;
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    const token = match[0];
    const start = match.index;
    const end = start + token.length;

    // Skip if this token is inside a registry key or URL range
    const insideSpecialRange = [...regKeyRanges, ...matches].some(
      range => start >= range.start && end <= range.end
    );
    if (insideSpecialRange) continue;

    const info = detectIocType(token, customPatterns);
    if (info) {
      matches.push({ start, end, token, info });
    }
  }

  // Sort by start position
  matches.sort((a, b) => a.start - b.start);

  debugLog('[Cross-Boundary] Found', matches.length, 'total IOC matches');

  return matches;
}

/**
 * Highlight a single-segment match (traditional approach)
 * @param {Object} spanData - Span data with segment and local positions
 * @param {Object} matchInfo - Match information
 * @param {Array} detectedIocs - Array to track detected IOCs
 */
function highlightSingleSegment(spanData, matchInfo, detectedIocs) {
  const { segment, localStart, localEnd } = spanData;
  const node = segment.node;
  const text = node.nodeValue;

  // Create document fragment with highlighted text
  const frag = document.createDocumentFragment();

  // Add text before match
  if (localStart > 0) {
    frag.appendChild(document.createTextNode(text.slice(0, localStart)));
  }

  // Create highlight span
  const span = document.createElement("span");
  span.textContent = text.slice(localStart, localEnd);
  span.className = HIGHLIGHT_CLASS;

  const bgColor = matchInfo.info.color || "#dddddd";

  span.style.backgroundColor = bgColor;
  span.style.borderRadius = "2px";
  span.style.padding = "0 2px";

  span.title = getTooltipText(matchInfo.info);
  span.dataset.mhIocType = matchInfo.info.type;
  span.dataset.mhIocIndex = detectedIocs.length;

  // Add to detected IOCs list
  detectedIocs.push({
    type: matchInfo.info.type,
    value: matchInfo.token,
    color: matchInfo.info.color || "#dddddd", // Include highlight color
    element: span
  });

  frag.appendChild(span);

  // Add text after match
  if (localEnd < text.length) {
    frag.appendChild(document.createTextNode(text.slice(localEnd)));
  }

  // Replace original node
  if (node.parentNode) {
    node.parentNode.replaceChild(frag, node);
  }
}

/**
 * Highlight a cross-boundary match by wrapping affected elements
 * @param {Array} spanningSegments - Array of spanning segment data
 * @param {Object} matchInfo - Match information
 * @param {Array} detectedIocs - Array to track detected IOCs
 */
function highlightCrossBoundary(spanningSegments, matchInfo, detectedIocs) {
  debugLog('[Cross-Boundary] Highlighting cross-boundary match:', matchInfo.token);
  debugLog('[Cross-Boundary] Spans', spanningSegments.length, 'segments');

  // Find common ancestor of all affected nodes
  let commonAncestor = spanningSegments[0].segment.node.parentElement;

  for (let i = 1; i < spanningSegments.length; i++) {
    const currentNode = spanningSegments[i].segment.node;

    // Find common ancestor
    while (commonAncestor && !commonAncestor.contains(currentNode)) {
      commonAncestor = commonAncestor.parentElement;
    }
  }

  if (!commonAncestor) {
    debugWarn('[Cross-Boundary] Could not find common ancestor, falling back to individual highlights');
    // Fallback: highlight each segment individually
    for (const spanData of spanningSegments) {
      highlightSingleSegment(spanData, matchInfo, detectedIocs);
    }
    return;
  }

  debugLog('[Cross-Boundary] Common ancestor:', commonAncestor.nodeName);

  // Wrap the common ancestor with a highlight indicator
  // We'll add a wrapper div that shows this contains a cross-boundary IOC
  const wrapper = document.createElement('span');
  wrapper.className = HIGHLIGHT_CLASS + ' ' + CROSS_BOUNDARY_WRAPPER_CLASS;

  const bgColor = matchInfo.info.color || "#dddddd";

  // Use a subtle left border instead of full background to avoid obscuring content
  wrapper.style.borderLeft = `4px solid ${bgColor}`;
  wrapper.style.paddingLeft = "4px";
  wrapper.style.display = "inline-block";
  wrapper.style.position = "relative";

  wrapper.title = `Cross-element IOC: ${matchInfo.token}\n${getTooltipText(matchInfo.info)}`;
  wrapper.dataset.mhIocType = matchInfo.info.type;
  wrapper.dataset.mhIocIndex = detectedIocs.length;
  wrapper.dataset.mhCrossBoundary = "true";
  wrapper.dataset.mhIocValue = matchInfo.token;

  // Move the common ancestor's children into the wrapper
  while (commonAncestor.firstChild) {
    wrapper.appendChild(commonAncestor.firstChild);
  }

  commonAncestor.appendChild(wrapper);

  // Add to detected IOCs list
  detectedIocs.push({
    type: matchInfo.info.type,
    value: matchInfo.token,
    color: matchInfo.info.color || "#dddddd", // Include highlight color
    element: wrapper,
    crossBoundary: true
  });

  debugLog('[Cross-Boundary] Created wrapper for cross-boundary IOC');
}

/**
 * Highlight IOCs in a container using text reconstruction
 * @param {Element} container - Container element to highlight within
 * @param {Array} customPatterns - Array of custom IOC patterns
 * @param {Array} detectedIocs - Array to track detected IOCs
 */
export function highlightWithReconstruction(container, customPatterns, detectedIocs) {
  debugLog('[Cross-Boundary] Starting cross-boundary highlighting on:', container.nodeName);

  // Step 1: Reconstruct visible text
  const reconstructed = reconstructText(container);

  if (!reconstructed.text || reconstructed.text.length === 0) {
    debugLog('[Cross-Boundary] No text to reconstruct');
    return;
  }

  // Step 2: Find IOC matches in reconstructed text
  const matches = findIocMatches(reconstructed.text, customPatterns);

  if (matches.length === 0) {
    debugLog('[Cross-Boundary] No IOC matches found');
    return;
  }

  debugLog('[Cross-Boundary] Processing', matches.length, 'matches');

  // Step 3: Process matches from end to start to avoid position shifts
  // Group by segments first to avoid processing same segment multiple times
  const processedSegments = new Set();

  for (let i = matches.length - 1; i >= 0; i--) {
    const match = matches[i];

    // Find which segments this match spans
    const spanningSegments = findSpanningSegments(match.start, match.end, reconstructed.segments);

    if (spanningSegments.length === 0) {
      debugWarn('[Cross-Boundary] No segments found for match:', match.token);
      continue;
    }

    // Check if any of these segments were already processed
    const alreadyProcessed = spanningSegments.some(span =>
      processedSegments.has(span.segment.node)
    );

    if (alreadyProcessed) {
      debugLog('[Cross-Boundary] Skipping already processed segment for:', match.token);
      continue;
    }

    // Mark segments as processed
    spanningSegments.forEach(span => processedSegments.add(span.segment.node));

    // Check if this is a cross-boundary match
    if (spanningSegments.length > 1 && isCrossBoundaryMatch(spanningSegments)) {
      debugLog('[Cross-Boundary] Cross-boundary match detected:', match.token);
      highlightCrossBoundary(spanningSegments, match, detectedIocs);
    } else {
      // Single segment or same parent - use traditional highlighting
      debugLog('[Cross-Boundary] Single-segment match:', match.token);
      highlightSingleSegment(spanningSegments[0], match, detectedIocs);
    }
  }

  debugLog('[Cross-Boundary] Completed cross-boundary highlighting');
}
