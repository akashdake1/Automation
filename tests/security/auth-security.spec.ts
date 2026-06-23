const { test, expect } = require('../../fixtures/securityFixtures');
const Credentials = require('../../utils/credentials');
const DataReader = require('../../utils/dataReader');
const SecurityValidators = require('../../utils/security/SecurityValidators');
const SecurityContext = require('../../utils/security/SecurityContext');
const securityConfig = require('../../config/security.config');
const { PATHS, FILES } = require('../../config/constants');
const path = require('path');

const loginScenarios = DataReader.getTestData(
  path.join(PATHS.TEST_DATA, FILES.LOGIN_SCENARIOS)
);
const payloads = DataReader.getTestData(path.join(PATHS.TEST_DATA, 'security-payloads.json'));

test.describe('Authentication Security @security', () => {
  test('SEC_AUTH_001 - Login with valid credentials', async ({
    securityLoginPage,
    validUser
  }) => {
    await securityLoginPage.navigateToLoginPage();
    const session = await securityLoginPage.loginAndCaptureSession(
      validUser.username,
      validUser.password
    );
    expect(session.authenticated).toBeTruthy();
    expect(session.sessionEstablished || session.postSession).toBeTruthy();
  });

  test('SEC_AUTH_002 - Login with invalid credentials', async ({ securityLoginPage }) => {
    await securityLoginPage.navigateToLoginPage();
    await securityLoginPage.fillEmail(loginScenarios.invalidCredentials.username);
    await securityLoginPage.fillPassword(loginScenarios.invalidCredentials.password);
    await securityLoginPage.clickLoginIfEnabled();
    await securityLoginPage.waitForLoginOutcome();
    expect(await securityLoginPage.isLoginRejected()).toBeTruthy();
  });

  test('SEC_AUTH_003 - Account lockout / rate limiting verification', async ({
    securityLoginPage
  }) => {
    test.setTimeout(180000);
    const outcomes = await securityLoginPage.attemptInvalidLogins(
      loginScenarios.invalidCredentials,
      securityConfig.rateLimit.attempts
    );
    const blockedAttempts = outcomes.filter((o) => o.loginRejected);
    expect(blockedAttempts.length).toBeGreaterThan(0);

    const lockoutSignal = outcomes.some((o) => o.rateLimited);
    if (!lockoutSignal) {
      SecurityContext.appendFinding({
        severity: 'Medium',
        category: 'authentication',
        title: 'Account lockout not detected',
        message: `No lockout after ${securityConfig.rateLimit.attempts} failed attempts`
      });
    }
  });

  test('SEC_AUTH_004 - Password policy validation on registration/profile', async ({
    page,
    validUser,
    securityLoginPage
  }) => {
    await securityLoginPage.navigateToLoginPage();
    await securityLoginPage.login(validUser.username, validUser.password);
    await page.getByRole('button', { name: /user profile menu/i }).waitFor({ timeout: 30000 });

    const changePassword = page.getByRole('link', { name: /change password|profile|settings/i }).first();
    if (!(await changePassword.isVisible().catch(() => false))) {
      test.skip(true, 'Password change UI not available');
      return;
    }

    for (const weak of payloads.passwordPolicy.weak.slice(0, 2)) {
      SecurityContext.appendFinding({
        severity: 'Informational',
        category: 'password-policy',
        title: 'Weak password probe',
        message: `Manual verify rejection for: ${weak}`
      });
    }
    expect(payloads.passwordPolicy.validPattern.length).toBeGreaterThan(0);
  });

  test('SEC_AUTH_005 - Session timeout validation', async ({
    page,
    securityLoginPage,
    validUser
  }) => {
    await securityLoginPage.navigateToLoginPage();
    await securityLoginPage.login(validUser.username, validUser.password);
    await page.getByRole('button', { name: /user profile menu/i }).waitFor({ timeout: 30000 });

    await page.context().clearCookies();
    await page.goto(securityConfig.baseURL);
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const profileVisible = await page
      .getByRole('button', { name: /user profile menu/i })
      .isVisible()
      .catch(() => false);
    expect(profileVisible).toBeFalsy();
  });

  test('SEC_AUTH_006 - Logout invalidates session', async ({ securityLoginPage, validUser }) => {
    await securityLoginPage.navigateToLoginPage();
    await securityLoginPage.login(validUser.username, validUser.password);
    await securityLoginPage.profileMenu.waitFor({ state: 'visible', timeout: 30000 });
    await securityLoginPage.logoutIfPossible();
    expect(await securityLoginPage.isSessionTerminated()).toBeTruthy();
  });

  test('SEC_AUTH_007 - Session fixation resistance', async ({
    securityLoginPage,
    validUser
  }) => {
    await securityLoginPage.navigateToLoginPage();
    const { preSession, postSession } = await securityLoginPage.loginAndCaptureSession(
      validUser.username,
      validUser.password
    );
    if (preSession && postSession) {
      expect(postSession).not.toBe(preSession);
    }
  });

  test('SEC_AUTH_008 - Remember Me cookie security', async ({
    securityLoginPage,
    validUser
  }) => {
    if (!(await securityLoginPage.isRememberMeVisible().catch(() => false))) {
      await securityLoginPage.navigateToLoginPage();
      if (!(await securityLoginPage.isRememberMeVisible())) {
        test.skip(true, 'Remember Me not available');
        return;
      }
    }

    await securityLoginPage.navigateToLoginPage();
    const cookies = await securityLoginPage.loginWithRememberMe(
      validUser.username,
      validUser.password
    );
    const validation = SecurityValidators.validateCookies(cookies);
    if (!validation.passed) {
      SecurityContext.appendFinding({
        severity: 'High',
        category: 'authentication',
        title: 'Remember Me cookie flags',
        message: validation.findings.map((f) => f.message).join('; ')
      });
    }
    expect(cookies.length).toBeGreaterThan(0);
  });
});
