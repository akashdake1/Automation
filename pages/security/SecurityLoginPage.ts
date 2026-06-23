const LoginPage = require('../LoginPage');
const DevTunnelHelper = require('../../utils/devTunnelHelper');
const SecurityValidators = require('../../utils/security/SecurityValidators');
const logger = require('../../utils/logger');

class SecurityLoginPage extends LoginPage {
  constructor(page) {
    super(page);
    this.profileMenu = page.getByRole('button', { name: /user profile menu/i });
    this.rateLimitHeading = page.getByRole('heading', { name: /too many attempts/i });
    this.backToLoginButton = page.getByRole('button', { name: /back to login/i });
  }

  async isRateLimited() {
    return this.rateLimitHeading.isVisible().catch(() => false);
  }

  async dismissRateLimitScreenIfPresent() {
    if (!(await this.isRateLimited())) {
      return false;
    }
    if (await this.backToLoginButton.isVisible().catch(() => false)) {
      await this.backToLoginButton.click();
      await this.emailField.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    }
    return true;
  }

  async navigateToLoginPage() {
    await super.navigateToLoginPage();
    await this.dismissRateLimitScreenIfPresent();
  }

  async waitForLoginOutcome() {
    await Promise.race([
      this.emailField.waitFor({ state: 'visible', timeout: 10000 }),
      this.rateLimitHeading.waitFor({ state: 'visible', timeout: 10000 }),
      this.profileMenu.waitFor({ state: 'visible', timeout: 10000 })
    ]).catch(() => {});
  }

  async isLoginRejected() {
    if (await this.profileMenu.isVisible().catch(() => false)) {
      return false;
    }
    return (await this.isLoginPageDisplayed()) || (await this.isRateLimited());
  }

  async getSessionCookies() {
    return this.page.context().cookies();
  }

  async getSessionFingerprint() {
    const cookies = await this.getSessionCookies();
    return this.page.evaluate((cookieNames) => {
      const storageKeys = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        storageKeys.push(localStorage.key(i));
      }
      return {
        cookieNames: cookieNames.sort(),
        storageKeys: storageKeys.sort()
      };
    }, cookies.map((cookie) => `${cookie.name}=${cookie.value}`));
  }

  async capturePreLoginSessionId() {
    const fingerprint = await this.getSessionFingerprint();
    return JSON.stringify(fingerprint);
  }

  async loginAndCaptureSession(username, password) {
    const preSession = await this.capturePreLoginSessionId();
    await this.login(username, password);
    await this.profileMenu.waitFor({ state: 'visible', timeout: 30000 });

    const postSession = await this.capturePreLoginSessionId();
    const authenticated = await this.profileMenu.isVisible().catch(() => false);
    const cookies = await this.getSessionCookies();

    return {
      preSession,
      postSession: authenticated ? postSession : null,
      sessionEstablished: authenticated && preSession !== postSession,
      authenticated,
      cookies
    };
  }

  async loginWithRememberMe(username, password) {
    await this.fillEmail(username);
    await this.fillPassword(password);
    if (await this.isRememberMeVisible()) {
      await this.toggleRememberMe(true);
    }
    await this.clickLoginIfEnabled();
    await this.profileMenu.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    return this.getSessionCookies();
  }

  async logoutIfPossible() {
    try {
      const ProfileSettingsPage = require('../ProfileSettingsPage');
      const profilePage = new ProfileSettingsPage(this.page);
      await profilePage.signOut();
      return true;
    } catch (error) {
      logger.warn(`UI logout failed, clearing session: ${error.message}`);
      await this.page.context().clearCookies();
      await this.page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      const envConfig = require('../../config/env.config');
      await this.page.goto(envConfig.loginUrl, { waitUntil: 'domcontentloaded' });
      await DevTunnelHelper.handleConsentPageIfPresent(this.page);
      return false;
    }
  }

  async isLoginPageDisplayed() {
    return this.isEmailFieldVisible();
  }

  async isSessionTerminated() {
    if (await this.isLoginPageDisplayed()) {
      return true;
    }
    return !(await this.profileMenu.isVisible().catch(() => false));
  }

  async attemptInvalidLogins(credentials, attempts = 5) {
    const outcomes = [];
    for (let i = 0; i < attempts; i += 1) {
      await this.navigateToLoginPage();
      const username =
        attempts > 1
          ? credentials.username.replace('@', `+${Date.now()}-${i}@`)
          : credentials.username;
      await this.fillEmail(username);
      await this.fillPassword(credentials.password);
      await this.clickLoginIfEnabled();
      await this.waitForLoginOutcome();
      const profileVisible = await this.profileMenu.isVisible().catch(() => false);
      const stillOnLogin = await this.isLoginPageDisplayed();
      const rateLimited = await this.isRateLimited();
      outcomes.push({
        attempt: i + 1,
        stillOnLogin,
        rateLimited,
        loginRejected: !profileVisible && (stillOnLogin || rateLimited),
        profileVisible
      });
    }
    return outcomes;
  }

  async validateResponseHeaders(url) {
    const response = await this.page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    await DevTunnelHelper.handleConsentPageIfPresent(this.page);
    const headers = response?.headers() || {};
    return SecurityValidators.validateSecurityHeaders(headers);
  }
}

module.exports = SecurityLoginPage;
