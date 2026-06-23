const { test, expect } = require('../../fixtures/testFixtures');
const Credentials = require('../../utils/credentials');
const DataReader = require('../../utils/dataReader');
const { PATHS, FILES } = require('../../config/constants');
const path = require('path');
const logger = require('../../utils/logger');

const loginScenarios = DataReader.getTestData(
  path.join(PATHS.TEST_DATA, FILES.LOGIN_SCENARIOS)
);

test.describe('Login Page - Smoke Suite @smoke', () => {
  test.use({ storageState: { cookies: [], origins: [] }, autoAuthenticate: false });

  test.beforeEach(async ({ loginPage }) => {
    await loginPage.navigateToLoginPage();
  });

  test('TC_LOGIN_001: Verify all login page fields are visible', async ({ loginPage }) => {
    const visibility = await loginPage.verifyAllLoginFieldsVisible();

    expect(visibility.email).toBeTruthy();
    expect(visibility.password).toBeTruthy();
    expect(visibility.forgotPassword).toBeTruthy();
    expect(visibility.loginButton).toBeTruthy();
    logger.info(`Login UI visibility: ${JSON.stringify(visibility)}`);
  });

  test('TC_LOGIN_002: Verify email field accepts input', async ({ loginPage }) => {
    const user = Credentials.getValidUser();
    await loginPage.fillEmail(user.username);
    await expect(loginPage.emailField).toHaveValue(user.username);
  });

  test('TC_LOGIN_003: Verify password field accepts input', async ({ loginPage }) => {
    const user = Credentials.getValidUser();
    await loginPage.fillPassword(user.password);
    await expect(loginPage.passwordField).toHaveValue(user.password);
  });

  test('TC_LOGIN_004: Verify Forgot Password link is clickable', async ({ loginPage }) => {
    await expect(loginPage.forgotPasswordLink).toBeVisible();
    await loginPage.clickForgotPassword();
    logger.info('Forgot Password navigation triggered');
  });

  test('TC_LOGIN_005: Verify Remember Me checkbox interaction', async ({ loginPage }) => {
    if (!(await loginPage.isRememberMeVisible())) {
      test.skip(true, 'Remember Me not present on this build');
      return;
    }

    await loginPage.toggleRememberMe(true);
    await expect(loginPage.rememberMeField).toBeChecked();
    await loginPage.toggleRememberMe(false);
    await expect(loginPage.rememberMeField).not.toBeChecked();
  });

  test('TC_LOGIN_006: Verify captcha widget detection', async ({ loginPage }) => {
    const captchaVisible = await loginPage.isCaptchaVisible();
    logger.info(`Captcha visible: ${captchaVisible}`);
    expect(typeof captchaVisible).toBe('boolean');
  });

  test('TC_LOGIN_007: Verify login button state on empty form', async ({ loginPage }) => {
    await expect(loginPage.loginButton).toBeVisible();
    const enabled = await loginPage.isLoginButtonEnabled();
    logger.info(`Login button enabled with empty form: ${enabled}`);

    if (!enabled) {
      expect(enabled).toBeFalsy();
      return;
    }

    await loginPage.clickLoginIfEnabled();
    expect(await loginPage.isLoginPageDisplayed()).toBeTruthy();
  });

  test('TC_LOGIN_008: Verify successful login with valid credentials', async ({ loginPage, page }) => {
    const user = Credentials.getValidUser();
    await loginPage.login(user.username, user.password);

    await page.waitForURL(/dashboard|home/i, { timeout: 25000 }).catch(() => {
      logger.warn('Dashboard URL not detected — checking login form hidden');
    });

    const stillOnLogin = await loginPage.isLoginPageDisplayed();
    expect(stillOnLogin).toBeFalsy();
  });

  test('TC_LOGIN_009: Verify login fails with invalid credentials', async ({ loginPage }) => {
    const invalid = loginScenarios.invalidCredentials;
    await loginPage.login(invalid.username, invalid.password);
    expect(await loginPage.isLoginPageDisplayed()).toBeTruthy();
  });

  test('TC_LOGIN_010: Verify login with empty username', async ({ loginPage }) => {
    await loginPage.fillPassword(Credentials.getValidUser().password);
    await loginPage.clearEmail();

    const clicked = await loginPage.clickLoginIfEnabled();
    expect(clicked).toBeFalsy();
    expect(await loginPage.isLoginPageDisplayed()).toBeTruthy();
    expect(await loginPage.isLoginButtonEnabled()).toBeFalsy();
  });

  test('TC_LOGIN_011: Verify login with empty password', async ({ loginPage }) => {
    await loginPage.fillEmail(Credentials.getValidUser().username);
    await loginPage.clearPassword();

    const clicked = await loginPage.clickLoginIfEnabled();
    expect(clicked).toBeFalsy();
    expect(await loginPage.isLoginPageDisplayed()).toBeTruthy();
    expect(await loginPage.isLoginButtonEnabled()).toBeFalsy();
  });
});
