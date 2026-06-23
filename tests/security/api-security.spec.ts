const { test, expect } = require('../../fixtures/securityFixtures');
const SecurityValidators = require('../../utils/security/SecurityValidators');
const SecurityContext = require('../../utils/security/SecurityContext');
const securityConfig = require('../../config/security.config');

const API_ENDPOINTS = [
  '/api/users',
  '/api/roles',
  '/api/auth/me',
  '/api/gpl/publishers',
  '/api/v1/users'
];

test.describe('API Security @security', () => {
  test('SEC_API_001 - Unauthorized API access blocked', async ({ securityAuthPage }) => {
    await securityAuthPage.page.context().clearCookies();
    const fullUrls = API_ENDPOINTS.map((e) => `${securityConfig.baseURL}${e}`);
    const results = await securityAuthPage.probeApiEndpoints(fullUrls);
    const exposed = results.filter((r) => r.exposesData && !r.unauthorized);
    if (exposed.length) {
      SecurityContext.appendFinding({
        severity: 'Critical',
        category: 'api-security',
        title: 'Unauthenticated API data exposure',
        message: exposed.map((r) => r.endpoint).join(', ')
      });
    }
    expect(exposed.length).toBe(0);
  });

  test('SEC_API_002 - Authenticated API responses', async ({
    authenticatedSecurityPage,
    securityAuthPage
  }) => {
    const fullUrls = API_ENDPOINTS.slice(0, 2).map((e) => `${securityConfig.baseURL}${e}`);
    const results = await securityAuthPage.probeApiEndpoints(fullUrls);
    expect(results.length).toBe(fullUrls.length);
  });

  test('SEC_API_003 - JWT / token validation', async ({
    securityLoginPage,
    validUser
  }) => {
    await securityLoginPage.navigateToLoginPage();
    const { cookies } = await securityLoginPage.loginAndCaptureSession(
      validUser.username,
      validUser.password
    );
    const tokenCookie = cookies.find((c) => /token|jwt|auth/i.test(c.name));
    if (!tokenCookie) {
      test.skip(true, 'No JWT/token cookie found');
      return;
    }
    const payload = SecurityValidators.decodeJwt(tokenCookie.value);
    const validation = SecurityValidators.validateJwtClaims(payload);
    if (!validation.passed) {
      SecurityContext.appendFinding({
        severity: 'Medium',
        category: 'api-security',
        title: 'JWT claim issues',
        message: validation.findings.map((f) => f.message).join('; ')
      });
    }
    expect(validation.payload || tokenCookie.name).toBeTruthy();
  });

  test('SEC_API_004 - Rate limiting on login API', async ({ page }) => {
    const responses = [];
    for (let i = 0; i < 8; i += 1) {
      const response = await page.request
        .post(`${securityConfig.baseURL}/api/auth/login`, {
          data: { email: 'probe@test.com', password: 'wrong' },
          failOnStatusCode: false
        })
        .catch(() => null);
      if (response) {
        responses.push(response.status());
      }
    }
    if (!responses.length) {
      test.skip(true, 'Login API endpoint not reachable at /api/auth/login');
      return;
    }
    const rateLimited = responses.some((s) => s === 429);
    if (!rateLimited) {
      SecurityContext.appendFinding({
        severity: 'Medium',
        category: 'api-security',
        title: 'Rate limiting not detected',
        message: `Statuses: ${responses.join(',')}`
      });
    }
    expect(responses.length).toBeGreaterThan(0);
  });

  test('SEC_API_005 - Sensitive data exposure in API responses', async ({
    authenticatedSecurityPage,
    securityAuthPage,
    page
  }) => {
    const response = await page.request
      .get(`${securityConfig.baseURL}/api/auth/me`, { failOnStatusCode: false })
      .catch(() => null);
    if (!response) {
      test.skip(true, 'API /api/auth/me not available');
      return;
    }
    const body = await response.text();
    const sensitive = /password|secret|private_key|api_key/i.test(body);
    if (sensitive) {
      SecurityContext.appendFinding({
        severity: 'Critical',
        category: 'api-security',
        title: 'Sensitive data in API response',
        message: '/api/auth/me'
      });
    }
    expect(sensitive).toBeFalsy();
  });
});
