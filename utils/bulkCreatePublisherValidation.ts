/**
 * Validation helpers for Bulk Create Publisher Website flows.
 */

const TAG_PATTERN = /^[a-z0-9-]{1,50}$/;

function stripProtocol(value) {
  return String(value || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');
}

function getDomain(url) {
  const normalized = stripProtocol(url);
  if (!normalized) {
    return '';
  }

  const host = normalized.split(/[/?#]/)[0];
  return host.toLowerCase();
}

function validateMatchingDomains(publisherUrl, sampleUrl) {
  const publisherDomain = getDomain(publisherUrl);
  const sampleDomain = getDomain(sampleUrl);

  if (!publisherDomain || !sampleDomain) {
    return {
      valid: false,
      publisherDomain,
      sampleDomain,
      message: 'Publisher URL domain and Sample URL domain could not be resolved'
    };
  }

  if (publisherDomain !== sampleDomain) {
    return {
      valid: false,
      publisherDomain,
      sampleDomain,
      message: 'Publisher URL domain and Sample URL domain do not match'
    };
  }

  return {
    valid: true,
    publisherDomain,
    sampleDomain,
    message: 'Domains match'
  };
}

function validateTagFormat(tag) {
  const value = String(tag || '').trim();

  if (!value) {
    return { valid: false, message: 'Tag is empty' };
  }

  if (value.length > 50) {
    return { valid: false, message: 'Tag exceeds 50 characters' };
  }

  if (/\s/.test(value)) {
    return { valid: false, message: 'Tag must not contain spaces' };
  }

  if (/[A-Z]/.test(value)) {
    return { valid: false, message: 'Tag must not contain uppercase letters' };
  }

  if (!TAG_PATTERN.test(value)) {
    return { valid: false, message: 'Tag contains disallowed characters' };
  }

  return { valid: true, message: 'Tag format is valid' };
}

function validateNumericPrice(value) {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return { valid: false, message: 'Price is empty' };
  }

  const numeric = Number(raw);
  if (!Number.isFinite(numeric)) {
    return { valid: false, message: `Price "${raw}" is not numeric` };
  }

  return { valid: true, value: numeric, message: 'Price is numeric' };
}

function validateArticleLengths(minLength, maxLength) {
  const min = Number(minLength);
  const max = Number(maxLength);

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { valid: false, message: 'Article lengths must be numeric' };
  }

  if (min > max) {
    return {
      valid: false,
      message: 'Article Min Length must not exceed Article Max Length'
    };
  }

  return { valid: true, message: 'Article length range is valid' };
}

module.exports = {
  TAG_PATTERN,
  getDomain,
  validateMatchingDomains,
  validateTagFormat,
  validateNumericPrice,
  validateArticleLengths,
  stripProtocol
};
