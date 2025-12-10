// ioc-detector.js
// IOC detection and classification logic

/**
 * Detect if a token is an IPv4 address
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isIPv4(v) {
  // Remove port if present
  const ipPart = v.split(':')[0];
  const m = ipPart.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const octets = m.slice(1).map((n) => parseInt(n, 10));
  return !octets.some((o) => o < 0 || o > 255);
}

/**
 * Detect if a token is a socket address (IP:Port)
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isSocketAddress(v) {
  const parts = v.split(':');
  if (parts.length !== 2) return false;

  const ipPart = parts[0];
  const portPart = parts[1];

  // Validate IP part
  const m = ipPart.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const octets = m.slice(1).map((n) => parseInt(n, 10));
  if (octets.some((o) => o < 0 || o > 255)) return false;

  // Validate port part (1-65535)
  const port = parseInt(portPart, 10);
  return port >= 1 && port <= 65535 && portPart === port.toString();
}

/**
 * Detect if a token is an IPv6 address
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isIPv6(v) {
  // Remove port if present (IPv6 with port uses brackets: [::1]:8080)
  let ipPart = v;
  if (v.startsWith('[') && v.includes(']:')) {
    ipPart = v.substring(1, v.indexOf(']:'));
  }
  return /^([0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}$/i.test(ipPart);
}

/**
 * Detect if a token is an email address
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isEmail(v) {
  // More robust email detection
  // Local part: alphanumeric, dots, hyphens, underscores
  // Domain part: must be valid domain format
  return /^[a-z0-9._+-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(v);
}

/**
 * Detect if a token is a URL
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isUrl(v) {
  // More robust URL detection with better handling of edge cases
  // Must start with http:// or https:// and have valid characters
  // Allow for paths, query strings, fragments, file extensions in URLs
  return /^https?:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(\:[0-9]+)?(\/[^\s'"<>]*)?$/i.test(v);
}

/**
 * Detect if a token is a Windows registry key
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isRegistryKey(v) {
  // Detect Windows registry keys (HKEY_*, HKLM\, HKCU\, etc.)
  // Registry keys can contain spaces, so we allow any characters after the backslash
  // Must start with valid hive prefix and contain at least one backslash
  return /^(HKEY_[A-Z_]+|HKLM|HKCU|HKCR|HKU|HKCC)\\.+$/i.test(v);
}

/**
 * Detect if a token is a domain
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isDomain(v) {
  // First check: is this a filename? (has extension but no subdomain structure)
  // Common standalone file pattern: word.ext (no multiple dots or complex structure)
  if (/^[a-z0-9_-]+\.(pkg|mod|app|dmg|deb|rpm)$/i.test(v)) {
    return false; // It's a filename
  }

  // Domain pattern: must have valid structure
  // Allows numeric subdomains (like 7051.gsm.360safe.company)
  // Allows underscores in domain parts (like winpy_no_rundll.org)
  // Must end with valid TLD (2+ letters)
  // Can have multiple subdomains with dots
  const domainPattern = /^([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)+[a-z]{2,}$/i;

  if (!domainPattern.test(v)) {
    return false;
  }

  // Extract the TLD (last part after final dot)
  const parts = v.split('.');
  const tld = parts[parts.length - 1].toLowerCase();

  // Known file extensions that should NOT be treated as TLDs
  const fileExtensions = [
    'exe', 'dll', 'sys', 'bat', 'cmd', 'ps1', 'sh', 'py', 'js', 'jar', 'war',
    'zip', 'rar', 'tar', 'gz', '7z', 'pdf', 'doc', 'docx', 'xls', 'xlsx',
    'ppt', 'pptx', 'txt', 'log', 'ini', 'cfg', 'conf', 'xml', 'json', 'csv',
    'dat', 'bin', 'img', 'iso', 'vhd', 'vmdk', 'ova', 'pkg', 'mod', 'dmg',
    'app', 'deb', 'rpm', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'ico'
  ];

  if (fileExtensions.includes(tld)) {
    return false;
  }

  // If it has only one dot and the part before the dot is short (< 3 chars),
  // it's likely a filename (e.g., "a.pkg", "EncMgr.pkg")
  if (parts.length === 2 && parts[0].length < 3) {
    return false;
  }

  // Valid domain!
  return true;
}

/**
 * Detect if a token is a file path or filename
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isFilePath(v) {
  // Detect common file extensions (expanded list)
  // Note: This should NOT trigger for URLs with these extensions
  return /\.(exe|dll|sys|bat|cmd|ps1|sh|py|js|jar|war|zip|rar|tar|gz|7z|pdf|doc|docx|xls|xlsx|ppt|pptx|txt|log|ini|cfg|conf|xml|json|csv|dat|bin|img|iso|vhd|vmdk|ova|pkg|mod|dmg|app|deb|rpm)$/i.test(v)
    && !/^https?:\/\//i.test(v); // Exclude URLs
}

/**
 * Detect if a token is hexadecimal
 * @param {string} v - Value to check
 * @returns {boolean}
 */
function isHex(v) {
  return /^[0-9a-f]+$/i.test(v);
}

/**
 * Detect if a token is a hash based on length and mode
 * @param {string} v - Value to check
 * @param {string} m - Detection mode
 * @returns {boolean}
 */
function isHash(v, m) {
  if (!isHex(v)) return false;
  const len = v.length;
  if (m === "basic" || m === "extended") {
    return len === 32 || len === 40 || len === 64 || len === 128;
  }
  if (m === "aggressive") {
    return len >= 16;
  }
  return false;
}

/**
 * Detect the type of IOC from a token using custom patterns
 * @param {string} token - Token to analyze
 * @param {Array} customPatterns - Array of custom IOC patterns from settings
 * @returns {Object|null} IOC info object or null if not an IOC
 */
export function detectIocType(token, customPatterns = []) {
  const original = token;
  let cleaned = original.trim();

  // Strip simple leading/trailing punctuation
  cleaned = cleaned
    .replace(/^[("'[\s]+/, "")
    .replace(/[)"'\],;:.]+$/, "");

  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();

  // --- Defang/refang logic ---
  let refanged = lower;
  let isDefanged = false;

  if (refanged.includes("[.]")) {
    refanged = refanged.replace(/\[\.\]/g, ".");
    isDefanged = true;
  }
  if (refanged.includes("(.)")) {
    refanged = refanged.replace(/\(\.\)/g, ".");
    isDefanged = true;
  }
  if (/^hxxp(s?):\/\//i.test(refanged)) {
    refanged = refanged.replace(/^hxxp(s?):\/\//i, "http$1://");
    isDefanged = true;
  }

  // --- Filter to enabled patterns only ---
  const enabledPatterns = customPatterns.filter(p => p.enabled !== false);

  // --- Test against each enabled pattern ---
  // Patterns are tested in order, so order matters!
  // Check cleaned value first (for non-defanged types like registry/cve)
  // Then check refanged value (for defangable types)
  for (const pattern of enabledPatterns) {
    try {
      const regex = new RegExp(pattern.regex, 'i'); // Case-insensitive by default

      // For defanged-specific patterns, only test the original cleaned value
      if (pattern.type === 'defanged') {
        if (isDefanged && regex.test(cleaned)) {
          return { type: pattern.type, color: pattern.color, defanged: true };
        }
        continue;
      }

      // For non-defanged types (registry, cve), test cleaned value
      if (['registry', 'cve'].includes(pattern.type)) {
        if (regex.test(cleaned)) {
          return { type: pattern.type, color: pattern.color, defanged: false };
        }
        continue;
      }

      // For all other types, test refanged value to handle defanging
      if (regex.test(refanged)) {
        return { type: pattern.type, color: pattern.color, defanged: isDefanged };
      }
    } catch (e) {
      console.error(`Invalid regex pattern "${pattern.name}":`, e);
      // Skip invalid patterns
    }
  }

  // If nothing matched but we detected defanging, return generic defanged type with default color
  if (isDefanged) {
    return { type: "defanged", color: "#fff3b0", defanged: true };
  }

  return null;
}

/**
 * Get tooltip text for an IOC
 * @param {Object} info - IOC info object
 * @returns {string} Tooltip text
 */
export function getTooltipText(info) {
  let typeLabel = "IOC";
  switch (info.type) {
    case "ip":
      typeLabel = "IP Address";
      break;
    case "socket":
      typeLabel = "Socket Address (IP:Port)";
      break;
    case "registry":
      typeLabel = "Windows Registry Key";
      break;
    case "domain":
      typeLabel = "Domain";
      break;
    case "url":
      typeLabel = "URL";
      break;
    case "email":
      typeLabel = "Email Address";
      break;
    case "hash":
      typeLabel = "Hash";
      break;
    case "cve":
      typeLabel = "CVE";
      break;
    case "filepath":
      typeLabel = "File Path";
      break;
    case "defanged":
      typeLabel = "Defanged IOC";
      break;
  }

  const defangedSuffix = info.defanged ? " (defanged)" : "";

  return `Type: ${typeLabel}${defangedSuffix}`;
}
