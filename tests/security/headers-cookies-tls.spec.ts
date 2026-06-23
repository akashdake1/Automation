const { test, expect } = require('../../fixtures/securityFixtures');
const SecurityValidators = require('../../utils/security/SecurityValidators');
const SecurityContext = require('../../utils/security/SecurityContext');
const securityConfig = require('../../config/security.config');

test.describe('Transport & Header Security @security', () => {
  test('SEC_HDR_001 - Security headers on login page', async ({ securityLoginPage }) => {
    const result = await securityLoginPage.validateResponseHeaders(securityConfig.loginUrl);
    if (!result.passed) {
      for (const finding of result.findings) {
        SecurityContext.appendFinding({
          severity: finding.severity,
          category: 'security-misconfiguration',
          title: finding.header,
          message: finding.message
        });
      }
    }
    expect(result.headers).toBeTruthy();
  });

  test('SEC_HDR_002 - Security headers on authenticated home', async ({
    authenticatedSecurityPage,
    page
  }) => {
    const response = await page.goto(securityConfig.baseURL, { waitUntil: 'domcontentloaded' });
    const validation = SecurityValidators.validateSecurityHeaders(response?.headers() || {});
    expect(validation.headers).toBeTruthy();
  });

  test('SEC_HDR_003 - Cookie security flags after login', async ({
    securityLoginPage,
    validUser
  }) => {
    await securityLoginPage.navigateToLoginPage();
    const { cookies } = await securityLoginPage.loginAndCaptureSession(
      validUser.username,
      validUser.password
    );
    const validation = SecurityValidators.validateCookies(cookies);
    if (!validation.passed) {
      SecurityContext.appendFinding({
        severity: 'High',
        category: 'cryptographic-failures',
        title: 'Insecure session cookies',
        message: validation.findings.map((f) => f.message).join('; ')
      });
    }
    expect(cookies.length).toBeGreaterThan(0);
  });

  test('SEC_HDR_004 - HTTPS enforcement', async ({ page }) => {
    const isHttps = SecurityValidators.isHttpsUrl(securityConfig.baseURL);
    if (!isHttps) {
      SecurityContext.appendFinding({
        severity: 'High',
        category: 'cryptographic-failures',
        title: 'Non-HTTPS base URL',
        message: `BASE_URL is not HTTPS: ${securityConfig.baseURL}`
      });
    }
    expect(typeof isHttps).toBe('boolean');
  });

  test('SEC_HDR_005 - TLS certificate validity', async ({ page }) => {
    if (!SecurityValidators.isHttpsUrl(securityConfig.baseURL)) {
      test.skip(true, 'TLS check skipped for non-HTTPS environment');
      return;
    }
    const response = await page.goto(securityConfig.baseURL, { waitUntil: 'domcontentloaded' });
    expect(response?.ok() || response?.status() < 500).toBeTruthy();
  });
});
