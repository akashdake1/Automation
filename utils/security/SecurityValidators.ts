// @ts-nocheck
const securityConfig = require('../../config/security.config');

class SecurityValidators {
  static escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  static validateSecurityHeaders(headers, rules = securityConfig.requiredHeaders) {
    const normalized = {};
    for (const [key, value] of Object.entries(headers || {})) {
      normalized[key.toLowerCase()] = value;
    }

    const findings = [];
    for (const [header, rule] of Object.entries(rules)) {
      const present = Boolean(normalized[header]);
      if (rule.required && !present) {
        findings.push({
          type: 'missing-header',
          header,
          severity: rule.severity,
          message: `Missing required header: ${header}`
        });
      }
    }
    return { passed: findings.length === 0, findings, headers: normalized };
  }

  static validateCookies(cookies, rules = securityConfig.cookieRules) {
    const findings = [];
    const sessionCookies = cookies.filter((cookie) =>
      rules.sessionNamePatterns.some((pattern) => pattern.test(cookie.name))
    );

    for (const cookie of sessionCookies) {
      if (rules.requireHttpOnly && !cookie.httpOnly) {
        findings.push({
          type: 'cookie-httponly',
          name: cookie.name,
          severity: 'High',
          message: `Session cookie "${cookie.name}" missing HttpOnly`
        });
      }
      if (rules.requireSecure && !cookie.secure) {
        findings.push({
          type: 'cookie-secure',
          name: cookie.name,
          severity: 'High',
          message: `Session cookie "${cookie.name}" missing Secure`
        });
      }
      if (rules.requireSameSite && !cookie.sameSite) {
        findings.push({
          type: 'cookie-samesite',
          name: cookie.name,
          severity: 'Medium',
          message: `Session cookie "${cookie.name}" missing SameSite`
        });
      }
    }

    return { passed: findings.length === 0, findings, sessionCookies };
  }

  static stripFormControlMarkup(html) {
    return String(html || '')
      .replace(/<input\b[^>]*>/gi, '')
      .replace(/<textarea\b[^>]*>[\s\S]*?<\/textarea>/gi, '')
      .replace(/<select\b[^>]*>[\s\S]*?<\/select>/gi, '');
  }

  static detectPayloadReflection(body, payload) {
    if (!body || !payload) {
      return false;
    }
    const raw = String(body);
    const decoded = raw
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
    return (
      raw.includes(payload) ||
      decoded.includes(payload) ||
      raw.includes(encodeURIComponent(payload))
    );
  }

  /** Flags XSS only when payload appears outside form control markup (real reflection). */
  static detectDangerousHtmlReflection(body, payload) {
    if (!body || !payload) {
      return false;
    }

    const sanitized = SecurityValidators.stripFormControlMarkup(body);
    if (!SecurityValidators.detectPayloadReflection(sanitized, payload)) {
      return false;
    }

    const decoded = sanitized
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

    if (/<script[\s>]/i.test(decoded) && /<script/i.test(String(payload))) {
      return true;
    }

    if (/on\w+\s*=|javascript:/i.test(String(payload))) {
      return decoded.includes(String(payload));
    }

    return SecurityValidators.detectPayloadReflection(sanitized, payload);
  }

  static detectSqlError(body) {
    const patterns = [
      /sql syntax/i,
      /mysql/i,
      /postgresql/i,
      /ora-\d{5}/i,
      /sqlite/i,
      /unclosed quotation mark/i,
      /syntax error/i,
      /odbc/i
    ];
    return patterns.some((pattern) => pattern.test(String(body || '')));
  }

  static detectErrorDisclosure(body) {
    const patterns = [
      /stack trace/i,
      /at Object\./,
      /Exception in thread/i,
      /Traceback \(most recent call last\)/i,
      /Internal Server Error/i
    ];
    return patterns.some((pattern) => pattern.test(String(body || '')));
  }

  static isHttpsUrl(url) {
    try {
      return new URL(url).protocol === 'https:';
    } catch {
      return false;
    }
  }

  static decodeJwt(token) {
    try {
      const parts = token.split('.');
      if (parts.length < 2) {
        return null;
      }
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return payload;
    } catch {
      return null;
    }
  }

  static validateJwtClaims(payload, { maxAgeSeconds = 86400 } = {}) {
    const findings = [];
    if (!payload) {
      findings.push({ severity: 'High', message: 'JWT payload could not be decoded' });
      return { passed: false, findings };
    }
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      findings.push({ severity: 'Medium', message: 'JWT is expired' });
    }
    if (!payload.exp) {
      findings.push({ severity: 'Medium', message: 'JWT missing exp claim' });
    }
    if (payload.exp && payload.iat && payload.exp - payload.iat > maxAgeSeconds) {
      findings.push({ severity: 'Low', message: 'JWT lifetime exceeds recommended max' });
    }
    return { passed: findings.length === 0, findings, payload };
  }
}

module.exports = SecurityValidators;
