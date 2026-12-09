/**
 * Security, sanitization, and input validation helpers for RESQNET AI.
 */

let monotonicSeq = 0;

/**
 * Generates collision-free deterministic IDs even when multiple operations run within 1ms.
 */
export function createUniqueId(prefix = 'ID') {
  monotonicSeq = (monotonicSeq + 1) % 1000000;
  return `${prefix}-${Date.now()}-${String(monotonicSeq).padStart(4, '0')}`;
}

/**
 * Sanitizes untrusted user/external text to prevent HTML/script injection and control-char abuse.
 */
export function sanitizeText(value, maxLength = 120) {
  if (value === null || value === undefined) return '';
  const cleaned = String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLength);
}

/**
 * Sanitizes export filenames to safe alphanumeric/hyphen/underscore characters.
 */
export function sanitizeFileName(name, fallback = 'resqnet-export') {
  const cleaned = String(name || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

/**
 * Validates that an external API URL uses HTTPS and matches an explicit hostname allowlist.
 */
export function validateExternalHttpsUrl(rawUrl, allowedHosts = []) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new Error('Malformed external API URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Insecure external protocol blocked; HTTPS is required.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not permitted.');
  }
  if (!allowedHosts.includes(parsed.hostname)) {
    throw new Error(`Untrusted external host blocked: ${parsed.hostname}`);
  }
  return parsed.toString();
}

/**
 * Validates geographic coordinate pairs.
 */
export function isValidCoordinatePair(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Sanitizes error messages before logging or rendering in UI (removes query strings & stack lines).
 */
export function sanitizeErrorMessage(err, fallback = 'Operation failed.') {
  const raw = err && typeof err.message === 'string' ? err.message : String(err || fallback);
  const singleLine = raw.split('\n')[0];
  const noUrls = singleLine.replace(/https?:\/\/[^\s)]+/gi, '[external-endpoint]');
  return sanitizeText(noUrls, 180) || fallback;
}

/**
 * Prototype-pollution-safe JSON parser.
 */
export function safeJsonParse(raw) {
  return JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}
