// token-engine.js
// Centralized token replacement engine for all URL templates

// ---------- Hash & Encoding Utilities ----------

export async function shaHex(algorithm, value) {
  try {
    const enc = new TextEncoder().encode(value);
    const buf = await crypto.subtle.digest(algorithm, enc);
    const arr = Array.from(new Uint8Array(buf));
    return arr.map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    console.warn("shaHex failed:", algorithm, e);
    return "";
  }
}

export function rot13(str) {
  return str.replace(/[a-zA-Z]/g, (c) => {
    const base = c <= "Z" ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

export function hexEncode(str) {
  const bytes = new TextEncoder().encode(str);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hexDecode(str) {
  const clean = str.replace(/[^0-9a-fA-F]/g, "");
  if (clean.length % 2 !== 0) return "";
  const bytes = [];
  for (let i = 0; i < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }
  try {
    return new TextDecoder().decode(new Uint8Array(bytes));
  } catch {
    return "";
  }
}

export function tryUrlDecode(v) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export function safeSlug(v) {
  return v.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9\-_.]/g, "");
}

export function safeFilename(v) {
  return v.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").slice(0, 255);
}

// ---------- Parsing Utilities ----------

export function parseIPv4(value) {
  const m = value.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const octets = m.slice(1).map((x) => parseInt(x, 10));
  if (octets.some((o) => o < 0 || o > 255)) return null;
  return octets;
}

export function parseDomain(value) {
  const v = value.trim().replace(/^https?:\/\//i, "").split("/")[0];
  if (!v || v.includes("@")) return null;
  const labels = v.split(".").filter(Boolean);
  if (labels.length < 2) return { tld: "", root: v, sub: "" };
  const tld = labels[labels.length - 1];
  const root = labels.slice(-2).join(".");
  const sub = labels.slice(0, -2).join(".");
  return { tld, root, sub };
}

export function parseEmail(value) {
  const m = value.trim().match(/^([^@]+)@(.+)$/);
  if (!m) return null;
  return { local: m[1], domain: m[2] };
}

export function uuidv4() {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  buf[6] = (buf[6] & 0x0f) | 0x40;
  buf[8] = (buf[8] & 0x3f) | 0x80;
  const hex = Array.from(buf).map((b) => b.toString(16).padStart(2, "0"));
  return (
    hex.slice(0, 4).join("") + "-" +
    hex.slice(4, 6).join("") + "-" +
    hex.slice(6, 8).join("") + "-" +
    hex.slice(8, 10).join("") + "-" +
    hex.slice(10, 16).join("")
  );
}

// ---------- Main Token Replacement Engine ----------

/**
 * Build a URL from a template string by replacing all tokens with computed values.
 * @param {string} template - The URL template with {token_*} placeholders
 * @param {string} rawValue - The input value to use for token replacement
 * @returns {Promise<string>} The final URL with all tokens replaced
 */
export async function buildUrlFromTemplate(template, rawValue) {
  const value = rawValue ?? "";
  const trimmed = value.trim();
  const encoded = encodeURIComponent(value);
  const lower = value.toLowerCase();
  const upper = value.toUpperCase();

  let base64;
  try {
    base64 = btoa(value);
  } catch {
    base64 = "";
  }

  const now = new Date();
  const timestamp = Math.floor(now.getTime() / 1000).toString();
  const iso = now.toISOString();
  const today = iso.slice(0, 10);

  const ip = parseIPv4(trimmed);
  const domain = parseDomain(trimmed);
  const email = parseEmail(trimmed);

  const handlers = {
    "{token_value}": () => value,
    "{token_trim}": () => trimmed,
    "{token_encoded}": () => encoded,
    "{token_urlencode}": () => encoded,
    "{token_urldecode}": () => tryUrlDecode(value),
    "{token_lower}": () => lower,
    "{token_upper}": () => upper,
    "{token_base64}": () => base64,
    "{token_base64url}": () => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
    "{token_nospace}": () => value.replace(/\s+/g, ""),
    "{token_nodash}": () => value.replace(/-/g, ""),
    "{token_noquotes}": () => value.replace(/['"]/g, ""),
    "{token_slug}": () => safeSlug(value),
    "{token_filename}": () => safeFilename(value),
    "{token_hex}": () => hexEncode(value),
    "{token_hex_decode}": () => hexDecode(value),
    "{token_rot13}": () => rot13(value),
    "{token_reverse}": () => value.split("").reverse().join(""),
    "{token_sha1}": () => shaHex("SHA-1", value),
    "{token_sha256}": () => shaHex("SHA-256", value),
    "{token_sha512}": () => shaHex("SHA-512", value),
    "{token_ip_octet1}": () => (ip ? ip[0].toString() : ""),
    "{token_ip_octet2}": () => (ip ? ip[1].toString() : ""),
    "{token_ip_octet3}": () => (ip ? ip[2].toString() : ""),
    "{token_ip_octet4}": () => (ip ? ip[3].toString() : ""),
    "{token_domain_tld}": () => (domain ? domain.tld : ""),
    "{token_domain_root}": () => (domain ? domain.root : ""),
    "{token_domain_sub}": () => (domain ? domain.sub : ""),
    "{token_email_local}": () => (email ? email.local : ""),
    "{token_email_domain}": () => (email ? email.domain : ""),
    "{token_timestamp}": () => timestamp,
    "{token_iso_datetime}": () => iso,
    "{token_today}": () => today,
    "{token_uuid}": () => uuidv4()
  };

  let result = template;

  for (const [token, fn] of Object.entries(handlers)) {
    if (!result.includes(token)) continue;
    try {
      const replacement = await fn();
      if (typeof replacement === "string") {
        result = result.split(token).join(replacement);
      } else {
        result = result.split(token).join(replacement != null ? String(replacement) : "");
      }
    } catch (e) {
      console.warn("Token handler failed for", token, e);
      result = result.split(token).join("");
    }
  }

  return result;
}
