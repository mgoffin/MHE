// domain-utils.js
// Utilities for domain matching with wildcard support

/**
 * Extract the hostname from a URL
 * @param {string} url - The URL to extract from
 * @returns {string|null} - The hostname or null if invalid
 */
export function extractHostname(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch (e) {
    // If URL parsing fails, might be just a hostname
    // Check if it looks like a hostname (no protocol, no path)
    if (url && !url.includes('://') && !url.includes('/')) {
      return url;
    }
    return null;
  }
}

/**
 * Check if a hostname matches a pattern (with wildcard support)
 *
 * Examples:
 * - "example.com" matches exactly "example.com" (not subdomains)
 * - "*.example.com" matches "www.example.com", "api.example.com", etc. (not "example.com" itself)
 * - "www.example.com" matches exactly "www.example.com"
 * - "*.www.example.com" matches "foo.www.example.com", "bar.www.example.com", etc.
 *
 * @param {string} hostname - The hostname to check
 * @param {string} pattern - The pattern to match against (may include wildcards)
 * @returns {boolean} - True if hostname matches pattern
 */
export function matchesDomainPattern(hostname, pattern) {
  if (!hostname || !pattern) {
    return false;
  }

  // Exact match
  if (hostname === pattern) {
    return true;
  }

  // Check if pattern has wildcard
  if (pattern.startsWith('*.')) {
    const baseDomain = pattern.substring(2); // Remove "*."

    // hostname must be a subdomain of baseDomain
    // e.g., "www.example.com" matches "*.example.com"
    // but "example.com" does NOT match "*.example.com"

    if (hostname.endsWith('.' + baseDomain)) {
      return true;
    }

    // Handle multiple wildcards: "*.*.example.com"
    // This is handled by checking if the pattern itself matches the hostname
    // after removing one subdomain level
    const hostnameParts = hostname.split('.');
    const patternParts = pattern.split('.');

    // If pattern has more parts than hostname, it can't match
    if (patternParts.length > hostnameParts.length) {
      return false;
    }

    // Match from right to left, allowing wildcards
    let hostnameIndex = hostnameParts.length - 1;
    let patternIndex = patternParts.length - 1;

    while (patternIndex >= 0) {
      const patternPart = patternParts[patternIndex];
      const hostnamePart = hostnameParts[hostnameIndex];

      if (patternPart === '*') {
        // Wildcard matches any single part
        patternIndex--;
        hostnameIndex--;
      } else if (patternPart === hostnamePart) {
        // Exact match
        patternIndex--;
        hostnameIndex--;
      } else {
        // No match
        return false;
      }
    }

    // Pattern matched all parts
    return true;
  }

  return false;
}

/**
 * Check if a URL or hostname is in the disabled domains list
 * @param {string} url - The URL or hostname to check
 * @param {string[]} disabledDomains - Array of disabled domain patterns
 * @returns {boolean} - True if the domain is disabled
 */
export function isDomainDisabled(url, disabledDomains) {
  if (!url || !disabledDomains || disabledDomains.length === 0) {
    return false;
  }

  const hostname = extractHostname(url);
  if (!hostname) {
    return false;
  }

  // Check against each pattern in the disabled list
  for (const pattern of disabledDomains) {
    if (matchesDomainPattern(hostname, pattern)) {
      return true;
    }
  }

  return false;
}

/**
 * Validate a domain pattern
 * @param {string} pattern - The pattern to validate
 * @returns {{valid: boolean, message: string}} - Validation result
 */
export function validateDomainPattern(pattern) {
  if (!pattern || pattern.trim() === '') {
    return { valid: false, message: 'Domain pattern cannot be empty' };
  }

  const trimmed = pattern.trim();

  // Check for invalid characters
  const invalidChars = /[^a-z0-9\-.*:\/]/i;
  if (invalidChars.test(trimmed)) {
    return { valid: false, message: 'Domain pattern contains invalid characters' };
  }

  // Check for consecutive dots
  if (trimmed.includes('..')) {
    return { valid: false, message: 'Domain pattern cannot have consecutive dots' };
  }

  // Check if it's a protocol pattern (chrome://, file://, etc.)
  if (trimmed.includes('://') || trimmed.endsWith(':')) {
    // Allow protocol patterns like "chrome://*", "file://*"
    return { valid: true, message: '' };
  }

  // Check for valid wildcard usage
  if (trimmed.includes('*')) {
    // Wildcards should only be used as full parts: "*.example.com" not "*example.com"
    const parts = trimmed.split('.');
    for (const part of parts) {
      if (part.includes('*') && part !== '*') {
        return { valid: false, message: 'Wildcard (*) must be a complete subdomain part (e.g., *.example.com)' };
      }
    }
  }

  return { valid: true, message: '' };
}
