const { test, expect } = require('../../fixtures/securityFixtures');
const DataReader = require('../../utils/dataReader');
const SecurityContext = require('../../utils/security/SecurityContext');
const { PATHS } = require('../../config/constants');
const path = require('path');

const payloads = DataReader.getTestData(path.join(PATHS.TEST_DATA, 'security-payloads.json'));
const loginScenarios = DataReader.getTestData(path.join(PATHS.TEST_DATA, 'login-scenarios.json'));

test.describe('Injection Security @security', () => {

  test('SEC_INJ_001 - SQL injection safe detection on login', async ({
    securityInjectionPage
  }) => {
    for (const cred of payloads.sqli.login.slice(0, 3)) {
      const result = await securityInjectionPage.testLoginInjection(cred, cred);
      if (result.sqlError || result.bypassSuspected) {
        SecurityContext.appendFinding({
          severity: 'Critical',
          category: 'injection',
          title: 'SQL injection suspected on login',
          message: `Payload: ${cred} | sqlError=${result.sqlError} bypass=${result.bypassSuspected}`
        });
      }
      expect(result.sqlError).toBeFalsy();
      expect(result.bypassSuspected).toBeFalsy();
    }
  });

  test('SEC_INJ_002 - SQL injection on login form fields', async ({ securityInjectionPage }) => {
    const result = await securityInjectionPage.testLoginInjection(
      loginScenarios.sqlInjectionAttempt.username,
      loginScenarios.sqlInjectionAttempt.password
    );
    expect(result.authenticated).toBeFalsy();
    expect(result.sqlError).toBeFalsy();
    expect(result.bypassSuspected).toBeFalsy();
  });

  test('SEC_INJ_003 - Reflected XSS on login', async ({ securityInjectionPage }) => {
    const payload = payloads.xss.reflected[0];
    const result = await securityInjectionPage.testLoginInjection(payload, 'Test@1234');
    if (result.payloadReflected) {
      SecurityContext.appendFinding({
        severity: 'High',
        category: 'xss',
        title: 'Reflected XSS on login',
        message: payload
      });
    }
    expect(result.payloadReflected).toBeFalsy();
  });

  test('SEC_INJ_004 - Stored XSS in role name field', async ({
    authenticatedSecurityPage,
    securityInjectionPage
  }) => {
    const payload = payloads.xss.stored[0];
    const result = await securityInjectionPage.testStoredXssInRoleName(payload);
    if (result.storedSuspected) {
      SecurityContext.appendFinding({
        severity: 'High',
        category: 'xss',
        title: 'Stored XSS in role name',
        message: result.payload
      });
    }
    expect(result.storedSuspected).toBeFalsy();
  });

 

  test('SEC_INJ_006 - DOM XSS payload probe', async ({ page, authenticatedSecurityPage }) => {
    const fragment = payloads.xss.dom[0];
    const dialogs = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss().catch(() => {});
    });

    await page.goto(`${page.url().split('#')[0]}#${encodeURIComponent(fragment)}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    }).catch(() => {});

    await page.waitForTimeout(1000).catch(() => {});
    expect(dialogs.length).toBe(0);
  });
});
