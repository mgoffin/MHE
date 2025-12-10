// text-reconstructor.js
// Reconstructs visible text from DOM nodes to enable cross-element IOC detection
// This solves the problem of HTML elements breaking up IOC strings

import { debugLog, debugWarn } from '../lib/debug-logger.js';

/**
 * Text segment representing a portion of reconstructed text
 * @typedef {Object} TextSegment
 * @property {number} start - Start position in reconstructed text
 * @property {number} end - End position in reconstructed text
 * @property {Node} node - The original DOM text node
 * @property {number} nodeStart - Start position within the node
 * @property {number} nodeEnd - End position within the node
 */

/**
 * Reconstructed text with mapping back to DOM nodes
 * @typedef {Object} ReconstructedText
 * @property {string} text - The reconstructed visible text
 * @property {TextSegment[]} segments - Mapping of text positions to DOM nodes
 */

const HIGHLIGHT_CLASS = "mh-ioc-highlight";

/**
 * Check if a node should be skipped during text reconstruction
 * @param {Node} node - Node to check
 * @returns {boolean}
 */
function shouldSkipNode(node) {
  if (!node || !node.parentNode) return true;

  const parent = node.parentNode;
  const tag = parent.nodeName;

  // Skip script, style, and form elements
  if (
    tag === "SCRIPT" ||
    tag === "STYLE" ||
    tag === "NOSCRIPT" ||
    tag === "TEXTAREA" ||
    tag === "INPUT" ||
    tag === "SELECT"
  ) {
    return true;
  }

  // Skip if already highlighted
  if (parent.closest && parent.closest("." + HIGHLIGHT_CLASS)) {
    return true;
  }

  // Skip if invisible
  if (parent.offsetParent === null && parent.nodeName !== 'BODY') {
    return true;
  }

  return false;
}

/**
 * Check if there's only invisible elements (like <wbr>) between two text nodes
 * @param {Node} node1 - First text node
 * @param {Node} node2 - Second text node
 * @returns {boolean}
 */
function hasOnlyInvisibleElementsBetween(node1, node2) {
  // If they share the same parent and are siblings, check what's between them
  if (node1.parentNode !== node2.parentNode) {
    return false;
  }

  let current = node1.nextSibling;
  while (current && current !== node2) {
    if (current.nodeType === Node.ELEMENT_NODE) {
      // Check if it's an invisible inline element
      if (current.nodeName !== 'WBR') {
        return false; // Found a visible element
      }
    } else if (current.nodeType === Node.TEXT_NODE) {
      // Check if it's non-empty
      if (current.nodeValue && current.nodeValue.trim()) {
        return false; // Found visible text
      }
    }
    current = current.nextSibling;
  }

  return current === node2;
}

/**
 * Reconstruct visible text from a container element
 * Builds a map between the reconstructed text and original DOM nodes
 * @param {Element} container - Container element to reconstruct text from
 * @returns {ReconstructedText}
 */
export function reconstructText(container) {
  debugLog('[Text Reconstructor] Reconstructing text from container:', container.nodeName);

  const segments = [];
  let reconstructedText = '';
  let currentPosition = 0;

  const walker = document.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) {
          return NodeFilter.FILTER_REJECT;
        }

        if (shouldSkipNode(node)) {
          return NodeFilter.FILTER_REJECT;
        }

        return NodeFilter.FILTER_ACCEPT;
      }
    },
    false
  );

  let node;
  let lastNode = null;
  let lastElement = null;

  while ((node = walker.nextNode())) {
    const currentElement = node.parentElement;
    const text = node.nodeValue;

    // Determine if we need to add a space between this node and the last one
    let shouldAddSpace = false;

    if (lastNode && lastElement !== currentElement) {
      const lastChar = reconstructedText[reconstructedText.length - 1];
      const firstChar = text[0];

      // Only consider adding space if neither end has whitespace
      if (lastChar && firstChar &&
          !/\s/.test(lastChar) && !/\s/.test(firstChar)) {

        // Check if the nodes are separated only by invisible elements like <wbr>
        // If they're siblings with only <wbr> between them, don't add space
        if (!hasOnlyInvisibleElementsBetween(lastNode, node)) {
          shouldAddSpace = true;
        }
      }
    }

    if (shouldAddSpace) {
      reconstructedText += ' ';
      currentPosition += 1;
    }

    const segmentStart = currentPosition;
    const segmentEnd = currentPosition + text.length;

    segments.push({
      start: segmentStart,
      end: segmentEnd,
      node: node,
      nodeStart: 0,
      nodeEnd: text.length
    });

    reconstructedText += text;
    currentPosition = segmentEnd;
    lastNode = node;
    lastElement = currentElement;
  }  debugLog('[Text Reconstructor] Reconstructed text length:', reconstructedText.length);
  debugLog('[Text Reconstructor] Number of segments:', segments.length);
  debugLog('[Text Reconstructor] Sample:', reconstructedText.substring(0, 200));

  return {
    text: reconstructedText,
    segments: segments
  };
}

/**
 * Find which segments a match spans across
 * @param {number} matchStart - Start position in reconstructed text
 * @param {number} matchEnd - End position in reconstructed text
 * @param {TextSegment[]} segments - Segment map
 * @returns {Array<{segment: TextSegment, localStart: number, localEnd: number}>}
 */
export function findSpanningSegments(matchStart, matchEnd, segments) {
  const spanning = [];

  for (const segment of segments) {
    // Check if this segment overlaps with the match
    if (segment.end <= matchStart) continue; // Segment is before match
    if (segment.start >= matchEnd) break; // Segment is after match (segments are in order)

    // Calculate the overlap
    const overlapStart = Math.max(matchStart, segment.start);
    const overlapEnd = Math.min(matchEnd, segment.end);

    // Convert to local coordinates within the segment
    const localStart = overlapStart - segment.start;
    const localEnd = overlapEnd - segment.start;

    spanning.push({
      segment: segment,
      localStart: localStart,
      localEnd: localEnd
    });
  }

  debugLog('[Text Reconstructor] Match spans', spanning.length, 'segments');

  return spanning;
}

/**
 * Extract the actual text from spanning segments
 * @param {Array<{segment: TextSegment, localStart: number, localEnd: number}>} spanningSegments
 * @returns {string}
 */
export function extractTextFromSpans(spanningSegments) {
  let extractedText = '';

  for (const span of spanningSegments) {
    const nodeText = span.segment.node.nodeValue;
    extractedText += nodeText.substring(span.localStart, span.localEnd);
  }

  return extractedText;
}

/**
 * Check if a match crosses element boundaries
 * @param {Array<{segment: TextSegment, localStart: number, localEnd: number}>} spanningSegments
 * @returns {boolean}
 */
export function isCrossBoundaryMatch(spanningSegments) {
  if (spanningSegments.length <= 1) return false;

  // Check if segments belong to different parent elements
  const firstParent = spanningSegments[0].segment.node.parentElement;
  for (let i = 1; i < spanningSegments.length; i++) {
    if (spanningSegments[i].segment.node.parentElement !== firstParent) {
      return true;
    }
  }

  return false;
}
