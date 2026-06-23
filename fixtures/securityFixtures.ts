const { test: base, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const Credentials = require('../utils/credentials');
const ZapClient = require('../utils/security/ZapClient');
const SecurityContext = require('../utils/security/SecurityContext');
const SecurityLoginPage = require('../pages/security/SecurityLoginPage');
const SecurityAuthorizationPage = require('../pages/security/SecurityAuthorizationPage');
const SecurityInjectionPage = require('../pages/security/SecurityInjectionPage');
const SecurityReportBuilder = require('../utils/security/SecurityReportBuilder');
const securityConfig = require('../config/security.config');
const { PATHS } = require('../config/constants');
const logger = require('../utils/logger');

let sharedZapClient;

function getZapClient() {
  if (!sharedZapClient) {
    sharedZapClient = new ZapClient();
  }
  return sharedZapClient;
}

const test = base.extend({
  zapClient: async ({}, use) => {
    const client = getZapClient();
    await use(client);
  },

  securityLoginPage: async ({ page }, use) => {
    await use(new SecurityLoginPage(page));
  },

  securityAuthPage: async ({ page }, use) => {
    await use(new SecurityAuthorizationPage(page));
  },

  securityInjectionPage: async ({ page }, use) => {
    await use(new SecurityInjectionPage(page));
  },

  validUser: async ({}, use) => {
    await use(Credentials.getValidUser());
  },

  authenticatedSecurityPage: async ({ page, securityLoginPage, validUser, zapClient }, use) => {
    await securityLoginPage.navigateToLoginPage();
    await securityLoginPage.login(validUser.username, validUser.password);
    await page.getByRole('button', { name: /user profile menu/i }).waitFor({
      state: 'visible',
      timeout: 30000
    });

    if (securityConfig.zap.runActiveScanAfterAuth) {
      try {
        await zapClient.accessUrl(securityConfig.baseURL);
        await zapClient.spider(securityConfig.baseURL).catch((e) =>
          logger.warn(`ZAP spider skipped: ${e.message}`)
        );
      } catch (error) {
        logger.warn(`ZAP post-auth scan skipped: ${error.message}`);
      }
    }

    await use(page);
  }
});

test.beforeEach(async ({}, testInfo) => {
  logger.info(`[SECURITY] Test started: ${testInfo.title}`);
});

test.afterEach(async ({ page }, testInfo) => {
  SecurityContext.appendPlaywrightResult({
    title: testInfo.title,
    status: testInfo.status,
    project: testInfo.project.name,
    duration: testInfo.duration
  });

  if (testInfo.status !== testInfo.expectedStatus) {
    const screenshotDir = PATHS.SECURITY_SCREENSHOTS;
    fs.mkdirSync(screenshotDir, { recursive: true });
    const filePath = path.join(
      screenshotDir,
      `${testInfo.title.replace(/[^a-z0-9-_]/gi, '_')}-${Date.now()}.png`
    );
    await page.screenshot({ path: filePath, fullPage: true }).catch(() => {});
    SecurityContext.appendFinding({
      severity: 'High',
      category: 'playwright-failure',
      title: testInfo.title,
      message: `Test failed: ${testInfo.error?.message || 'unknown'}`,
      screenshot: filePath
    });
  }

  logger.info(`[SECURITY] Test completed: ${testInfo.title} | ${testInfo.status}`);
});

module.exports = { test, expect, getZapClient, SecurityReportBuilder };
