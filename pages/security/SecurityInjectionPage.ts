const BasePage = require('../BasePage');
const LoginPage = require('../LoginPage');
const RoleManagementPage = require('../RoleManagementPage');
const SecurityValidators = require('../../utils/security/SecurityValidators');
const envConfig = require('../../config/env.config');
const logger = require('../../utils/logger');

class SecurityInjectionPage extends BasePage {
  constructor(page) {
    super(page);
    this.loginPage = new LoginPage(page);
    this.rolesPage = new RoleManagementPage(page);
  }

  async testLoginInjection(username, password) {
    await this.loginPage.navigateToLoginPage();
    await this.loginPage.fillEmail(username);
    await this.loginPage.fillPassword(password);

    const submitted = await this.loginPage.clickLoginIfEnabled();
    if (!submitted) {
      logger.info('Login blocked by client-side validation — expected for malformed payloads');
      await this.page.waitForTimeout(1000);
      const body = await this.page.content();
      return {
        sqlError: SecurityValidators.detectSqlError(body),
        errorDisclosure: SecurityValidators.detectErrorDisclosure(body),
        payloadReflected: SecurityValidators.detectDangerousHtmlReflection(body, username),
        authenticated: false,
        bypassSuspected: false,
        loginBlockedByClientValidation: true
      };
    }

    await this.page.waitForTimeout(2000);
    const body = await this.page.content();
    const profileVisible = await this.page
      .getByRole('button', { name: /user profile menu/i })
      .isVisible()
      .catch(() => false);

    return {
      sqlError: SecurityValidators.detectSqlError(body),
      errorDisclosure: SecurityValidators.detectErrorDisclosure(body),
      payloadReflected: SecurityValidators.detectDangerousHtmlReflection(body, username),
      authenticated: profileVisible,
      bypassSuspected: profileVisible && /'|"|--|OR/i.test(username),
      loginBlockedByClientValidation: false
    };
  }

  async testStoredXssInRoleName(payload) {
    const uniquePayload = `${payload.slice(0, 40)}_${Date.now()}`;

    await this.rolesPage.navigateToRolesPage();
    await this.rolesPage.openAddRoleModal();
    await this.rolesPage.nameInput.fill(uniquePayload);

    const saveBtn = this.rolesPage.getSaveRoleButton();
    let saved = false;

    if (await saveBtn.isEnabled().catch(() => false)) {
      await saveBtn.click({ force: true }).catch(() => {});
      await this.rolesPage.roleFormDialog
        .waitFor({ state: 'hidden', timeout: 15000 })
        .catch(() => {});
      saved = !(await this.rolesPage.roleFormDialog.isVisible().catch(() => false));
    }

    if (saved) {
      await this.rolesPage.navigateToRolesPage();
      await this.page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
      await this.page.waitForTimeout(1500);
    }

    const afterBody = await this.page.content();
    const storedSuspected =
      saved && SecurityValidators.detectDangerousHtmlReflection(afterBody, uniquePayload);

    return {
      saved,
      storedSuspected,
      payload: uniquePayload
    };
  }

  async testReflectedSearchInput(payload, inputSelector = 'input[type="search"], input[placeholder*="Search"]') {
    const input = this.page.locator(inputSelector).first();
    if (!(await input.isVisible().catch(() => false))) {
      return { skipped: true, reason: 'No search input found' };
    }
    await input.fill(payload);
    await this.page.keyboard.press('Enter').catch(() => {});
    await this.page.waitForTimeout(1500);
    const body = await this.page.content();
    return {
      reflected: SecurityValidators.detectDangerousHtmlReflection(body, payload),
      payload
    };
  }
}

module.exports = SecurityInjectionPage;
