// refang-utils.js
// Utilities for converting defanged IOCs back to their original form

/**
 * Refang a defanged IOC value
 * Converts defanged indicators back to their original form for hunting
 * 
 * Common defanging patterns:
 * - [.] or (.) → .
 * - hxxp/hxxps → http/https
 * - [@] or (@) → @
 * - [:] or (:) → :
 * 
 * @param {string} value - The potentially defanged value
 * @returns {string} The refanged (original) value
 */
export function refangValue(value) {
  if (!value || typeof value !== 'string') {
    return value;
  }

  let refanged = value;

  // Replace [.] with .
  refanged = refanged.replace(/\[\.\]/g, '.');
  
  // Replace (.) with .
  refanged = refanged.replace(/\(\.\)/g, '.');
  
  // Replace [@] with @
  refanged = refanged.replace(/\[@\]/g, '@');
  
  // Replace (@) with @
  refanged = refanged.replace(/\(@\)/g, '@');
  
  // Replace [:] with :
  refanged = refanged.replace(/\[:\]/g, ':');
  
  // Replace (:) with :
  refanged = refanged.replace(/\(:\)/g, ':');
  
  // Replace [://] with ://
  refanged = refanged.replace(/\[:\/\/\]/g, '://');
  
  // Replace (://) with ://
  refanged = refanged.replace(/\(:\/\/\)/g, '://');
  
  // Replace hxxp:// with http://
  refanged = refanged.replace(/hxxp:\/\//gi, 'http://');
  
  // Replace hxxps:// with https://
  refanged = refanged.replace(/hxxps:\/\//gi, 'https://');

  // Additional edge cases:
  // Replace [/] with /
  refanged = refanged.replace(/\[\/\]/g, '/');
  
  // Replace (/) with /
  refanged = refanged.replace(/\(\/\)/g, '/');

  return refanged;
}

/**
 * Check if a value appears to be defanged
 * @param {string} value - The value to check
 * @returns {boolean} True if the value appears to be defanged
 */
export function isDefanged(value) {
  if (!value || typeof value !== 'string') {
    return false;
  }

  // Check for common defanging patterns
  const defangPatterns = [
    /\[\.\]/,      // [.]
    /\(\.\)/,      // (.)
    /\[@\]/,       // [@]
    /\(@\)/,       // (@)
    /\[:\]/,       // [:]
    /\(:\)/,       // (:)
    /\[:\/\/\]/,   // [://]
    /\(:\/\/\)/,   // (://)
    /hxxp:\/\//i,  // hxxp://
    /hxxps:\/\//i  // hxxps://
  ];

  return defangPatterns.some(pattern => pattern.test(value));
}
