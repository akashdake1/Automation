/**
 * Mirrors GPL shared website URL rules (websiteValidationConstants.js).
 * Used to assert expected valid/invalid outcomes in publisher modal tests.
 */

const DISALLOWED_CHARS = /[^a-zA-Z0-9./-]/;
const SCRIPT_OR_INDEX = /\.(php|asp|aspx|cgi|html?)$/i;
const HOSTING_PLACEHOLDERS = /\/defaultwebpage$/i;
const IP_LIKE = /^\d{1,3}(\.\d{1,3}){2,3}$/;
const IP_IN_DOMAIN = /^\d{1,3}(\.\d{1,3}){2}\.[a-z]+$/i;
const TRAILING_DOT = /\.$/;
const PATH_DOT_SEGMENT = /\/[^/]*\.[^/]*$/;
const PATH_DOT_DIGITS = /\/[^/]*\.\d+$/;
const UNDERSCORE_IN_PATH = /\/[^/]*_[^/]*/;

function stripProtocol(value) {
  return String(value || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');
}

function isValidPublisherWebsiteUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) {
    return false;
  }

  const normalized = stripProtocol(raw);
  if (!normalized || DISALLOWED_CHARS.test(normalized)) {
    return false;
  }

  if (/\s/.test(normalized) || /[?#]/.test(normalized)) {
    return false;
  }

  if (TRAILING_DOT.test(normalized) || IP_LIKE.test(normalized) || IP_IN_DOMAIN.test(normalized)) {
    return false;
  }

  const slashIndex = normalized.indexOf('/');
  if (slashIndex >= 0) {
    const path = normalized.slice(slashIndex + 1);
    if (!path) {
      return false;
    }
    if (
      PATH_DOT_SEGMENT.test(`/${path}`) ||
      PATH_DOT_DIGITS.test(`/${path}`) ||
      UNDERSCORE_IN_PATH.test(`/${path}`) ||
      SCRIPT_OR_INDEX.test(`/${path}`) ||
      HOSTING_PLACEHOLDERS.test(`/${path}`)
    ) {
      return false;
    }
  }

  return true;
}

function isInvalidPublisherWebsiteUrl(value) {
  return !isValidPublisherWebsiteUrl(value);
}

module.exports = {
  isValidPublisherWebsiteUrl,
  isInvalidPublisherWebsiteUrl,
  stripProtocol
};
