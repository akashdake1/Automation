const BasePage = require('./BasePage');

const LoginSelectors = require('../selectors/login.selectors');

const WaitHelper = require('../utils/waitHelper');

const envConfig = require('../config/env.config');

const DevTunnelHelper = require('../utils/devTunnelHelper');

const logger = require('../utils/logger');



/**

 * Login Page Object — email, password, forgot password, remember me, captcha, login button.

 */

class LoginPage extends BasePage {

  constructor(page) {

    super(page);

    this.selectors = LoginSelectors;

    this.wait = new WaitHelper(page);



    this.emailField = page.locator('#email').or(page.getByRole('textbox', { name: /^email$/i }));

    this.passwordField = page.locator('#password').or(page.getByRole('textbox', { name: /^password$/i }));

    this.rememberMeField = page.getByRole('checkbox', { name: /remember me/i });

    this.forgotPasswordLink = page.getByRole('link', { name: /forgot password/i });

    this.loginButton = page.getByRole('button', { name: /^login$/i });

  }



  async prepareTunnelAccess(url = envConfig.loginUrl) {

    await DevTunnelHelper.addTunnelConsentCookie(this.page.context(), url);

  }



  async safeFill(locator, value) {

    await locator.waitFor({ state: 'visible', timeout: 15000 });

    await DevTunnelHelper.handleConsentPageIfPresent(this.page);

    try {

      await locator.fill(String(value), { timeout: 10000 });

    } catch {

      await locator.fill(String(value), { force: true, timeout: 10000 });

    }

  }



  async safeClick(locator, options: any = {}) {

    const timeout = options.timeout ?? 15000;

    await locator.waitFor({ state: 'visible', timeout });

    await DevTunnelHelper.handleConsentPageIfPresent(this.page);

    try {

      await locator.click({ timeout });

    } catch {

      await locator.click({ force: true, timeout });

    }

  }



  async navigateToLoginPage() {
    try {
      await this.prepareTunnelAccess(envConfig.loginUrl);

      for (let attempt = 0; attempt < 3; attempt += 1) {
        await this.page.goto(envConfig.loginUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 60000
        });
        await DevTunnelHelper.handleConsentPageIfPresent(this.page);

        if (await this.isEmailFieldVisible()) {
          logger.info('Navigated to login page');
          return;
        }

        await this.page.waitForTimeout(1000);
      }

      await this.emailField.waitFor({ state: 'visible', timeout: 20000 });
      logger.info('Navigated to login page');
    } catch (error) {
      logger.error(`Failed to navigate to login page: ${error.message}`);
      throw error;
    }
  }



  async isEmailFieldVisible() {

    return this.emailField.isVisible().catch(() => false);

  }



  async isPasswordFieldVisible() {

    return this.passwordField.isVisible().catch(() => false);

  }



  async isForgotPasswordVisible() {

    return this.forgotPasswordLink.isVisible().catch(() => false);

  }



  async isRememberMeVisible() {

    return this.rememberMeField.isVisible().catch(() => false);

  }



  async isCaptchaVisible() {

    const captcha = this.page.locator(this.selectors.captcha);

    const count = await captcha.count();

    for (let i = 0; i < count; i++) {

      if (await captcha.nth(i).isVisible()) {

        return true;

      }

    }

    return false;

  }



  async isLoginButtonVisible() {

    return this.loginButton.isVisible().catch(() => false);

  }



  async isLoginButtonEnabled() {

    return this.loginButton.isEnabled().catch(() => false);

  }



  async fillEmail(email) {

    await this.safeFill(this.emailField, email);

    logger.info('Email field filled');

  }



  async fillPassword(password) {

    await this.safeFill(this.passwordField, password);

    logger.info('Password field filled');

  }



  async clearEmail() {

    await this.emailField.clear();

  }



  async clearPassword() {

    await this.passwordField.clear();

  }



  async toggleRememberMe(checked = true) {

    const visible = await this.isRememberMeVisible();

    if (!visible) {

      throw new Error('Remember Me checkbox not found');

    }

    const isChecked = await this.rememberMeField.isChecked().catch(() => false);

    if (checked !== isChecked) {

      await this.page.getByText('Remember Me', { exact: true }).click({ timeout: 10000, force: true });

      logger.info(`Remember Me set to: ${checked}`);

    }

  }



  async clickForgotPassword() {

    await this.safeClick(this.forgotPasswordLink);

    logger.info('Clicked Forgot Password link');

  }



  async clickLoginIfEnabled() {

    await this.loginButton.waitFor({ state: 'visible', timeout: 10000 });

    for (let i = 0; i < 20; i++) {

      if (await this.isLoginButtonEnabled()) break;

      await this.page.waitForTimeout(500);

    }

    if (!(await this.isLoginButtonEnabled())) {

      logger.info('Login button is disabled — click skipped');

      return false;

    }

    await this.safeClick(this.loginButton);

    logger.info('Login button clicked');

    return true;

  }



  async login(email, password, options: any = {}) {

    const { rememberMe = false } = options;

    try {

      logger.info(`Attempting login for: ${email}`);

      await this.fillEmail(email);

      await this.fillPassword(password);

      if (rememberMe) {

        try {

          await this.toggleRememberMe(true);

        } catch {

          logger.warn('Remember Me checkbox not available — continuing without it');

        }

      }

      await this.clickLoginIfEnabled();

      await DevTunnelHelper.handleConsentPageIfPresent(this.page);

      await this.page.waitForLoadState('domcontentloaded').catch(() => {});

    } catch (error) {

      logger.error(`Login failed: ${error.message}`);

      throw error;

    }

  }



  async isLoginPageDisplayed() {

    return this.isEmailFieldVisible();

  }



  async verifyAllLoginFieldsVisible() {

    return {

      email: await this.isEmailFieldVisible(),

      password: await this.isPasswordFieldVisible(),

      forgotPassword: await this.isForgotPasswordVisible(),

      rememberMe: await this.isRememberMeVisible(),

      captcha: await this.isCaptchaVisible(),

      loginButton: await this.isLoginButtonVisible()

    };

  }

}



module.exports = LoginPage;

