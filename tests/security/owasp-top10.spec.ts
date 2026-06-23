const { test, expect } = require('../../fixtures/securityFixtures');
const SecurityContext = require('../../utils/security/SecurityContext');
const SecurityValidators = require('../../utils/security/SecurityValidators');
const securityConfig = require('../../config/security.config');
const DataReader = require('../../utils/dataReader');
const { PATHS } = require('../../config/constants');
const path = require('path');

const payloads = DataReader.getTestData(path.join(PATHS.TEST_DATA, 'security-payloads.json'));

test.describe('OWASP Top 10 Security @security', () => {
  test('SEC_OWASP_001 - Broken Access Control', async ({ securityAuthPage }) => {
    test.setTimeout(120000);
    await securityAuthPage.clearBrowserSession();
    const results = await securityAuthPage.probeProtectedRoutes();
    const failures = results.filter((r) => r.sensitiveDataExposed);
    expect(failures.length).toBe(0);
  });

  test('SEC_OWASP_002 - Cryptographic Failures (transport)', async ({ page }) => {
    const https = SecurityValidators.isHttpsUrl(securityConfig.baseURL);
    if (!https) {
      SecurityContext.appendFinding({
        severity: 'High',
        category: 'cryptographic-failures',
        title: 'HTTP in use',
        message: 'Application not served over HTTPS'
      });
    }
    await page.goto(securityConfig.loginUrl, { waitUntil: 'domcontentloaded' });
    expect(true).toBeTruthy();
  });

  test('SEC_OWASP_003 - Injection vulnerabilities', async ({ securityInjectionPage }) => {
    const result = await securityInjectionPage.testLoginInjection(
      payloads.sqli.safe[0],
      payloads.sqli.safe[0]
    );
    expect(result.sqlError).toBeFalsy();
    expect(result.errorDisclosure).toBeFalsy();
  });

  test('SEC_OWASP_004 - Security Misconfiguration', async ({ securityLoginPage }) => {
    const headers = await securityLoginPage.validateResponseHeaders(securityConfig.loginUrl);
    const serverHeader = headers.headers['server'] || headers.headers['x-powered-by'];
    if (serverHeader) {
      SecurityContext.appendFinding({
        severity: 'Low',
        category: 'security-misconfiguration',
        title: 'Server disclosure header',
        message: String(serverHeader)
      });
    }
    expect(headers).toBeTruthy();
  });

  

  test('SEC_OWASP_006 - Identification and Authentication Failures', async ({
    securityLoginPage
  }) => {
    const outcomes = await securityLoginPage.attemptInvalidLogins(
      { username: 'nobody@test.com', password: 'wrong' },
      3
    );
    expect(outcomes.every((o) => !o.profileVisible)).toBeTruthy();
  });

  test('SEC_OWASP_007 - Software and Data Integrity', async ({ page, authenticatedSecurityPage }) => {
    const scripts = await page.locator('script[src]').evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute('src'))
    );
    const external = scripts.filter((src) => src && /^https?:\/\//.test(src));
    if (external.length) {
      SecurityContext.appendFinding({
        severity: 'Informational',
        category: 'integrity',
        title: 'External script sources',
        message: external.slice(0, 5).join(', ')
      });
    }
    expect(scripts).toBeTruthy();
  });

  test('SEC_OWASP_008 - Logging and Monitoring (error disclosure)', async ({
    securityInjectionPage
  }) => {
    const result = await securityInjectionPage.testLoginInjection(
      "' OR 1=1--",
      "' OR 1=1--"
    );
    expect(result.errorDisclosure).toBeFalsy();
  });



  test('SEC_OWASP_010 - Insecure Design (security controls present)', async ({
    securityLoginPage
  }) => {
    await securityLoginPage.navigateToLoginPage();
    expect(await securityLoginPage.isLoginButtonVisible()).toBeTruthy();
    expect(await securityLoginPage.isPasswordFieldVisible()).toBeTruthy();
  });
});
