// theme-utils.js
// Theme detection and color adjustment utilities

export const DEFAULT_COLORS = {
  ip: "#cfe8ff",
  socket: "#b3d9ff",     // Darker blue for socket addresses
  registry: "#ffe6cc",   // Light orange for registry keys
  domain: "#e1ffc7",
  url: "#ffe4b5",
  email: "#ffd6e7",
  hash: "#e6ccff",
  cve: "#ffd1dc",
  filepath: "#e0e0e0",   // Gray for file paths
  defanged: "#fff3b0",
  other: "#dddddd"
};

let isDarkTheme = false;

/**
 * Parse RGB color string
 * @param {string} str - RGB/RGBA color string
 * @returns {Object} RGB values
 */
function parseRgb(str) {
  const m = str.match(/rgba?\s*\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (!m) return { r: 255, g: 255, b: 255 };
  return {
    r: Math.max(0, Math.min(255, parseFloat(m[1]) || 255)),
    g: Math.max(0, Math.min(255, parseFloat(m[2]) || 255)),
    b: Math.max(0, Math.min(255, parseFloat(m[3]) || 255))
  };
}

/**
 * Update theme info based on page background
 */
export function updateThemeInfo() {
  try {
    const bodyStyle = window.getComputedStyle(document.body);
    const bg = bodyStyle.backgroundColor || "rgb(255,255,255)";
    const { r, g, b } = parseRgb(bg);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    isDarkTheme = luminance < 128;
  } catch (e) {
    isDarkTheme = false;
  }
}

/**
 * Convert hex color to RGB object
 * @param {string} hex - Hex color string
 * @returns {Object} RGB values
 */
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return { r, g, b };
  }
  return { r: 207, g: 232, b: 255 };
}

/**
 * Convert RGB to hex color
 * @param {number} r - Red value
 * @param {number} g - Green value
 * @param {number} b - Blue value
 * @returns {string} Hex color string
 */
function rgbToHex(r, g, b) {
  const toHex = (v) => v.toString(16).padStart(2, "0");
  return "#" + toHex(r) + toHex(g) + toHex(b);
}

/**
 * Adjust color for current theme (dark/light)
 * @param {string} baseHex - Base hex color
 * @returns {string} Adjusted hex color
 */
function adjustColorForTheme(baseHex) {
  const { r, g, b } = hexToRgb(baseHex);
  if (isDarkTheme) {
    const nr = Math.round(r + (255 - r) * 0.25);
    const ng = Math.round(g + (255 - g) * 0.25);
    const nb = Math.round(b + (255 - b) * 0.25);
    return rgbToHex(nr, ng, nb);
  } else {
    const nr = Math.round(r * 0.9);
    const ng = Math.round(g * 0.9);
    const nb = Math.round(b * 0.9);
    return rgbToHex(nr, ng, nb);
  }
}

/**
 * Get color for IOC type with theme adjustment
 * @param {string} typeKey - IOC type key
 * @param {Object} iocColors - Color map
 * @returns {string} Adjusted hex color
 */
export function getColorForType(typeKey, iocColors) {
  const base =
    iocColors[typeKey] || DEFAULT_COLORS[typeKey] || DEFAULT_COLORS.other;
  return adjustColorForTheme(base);
}
