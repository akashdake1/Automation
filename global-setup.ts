const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { PATHS } = require('./config/constants');
const { loadEnv } = require('./config/loadEnv');
loadEnv();
const EmailSender = require('./utils/emailSender');
const DevTunnelHelper = require('./utils/devTunnelHelper');
const envConfig = require('./config/env.config');
const { grantBrowserPermissions, getContextPermissionOptions } = require('./utils/browserPermissions');

const { ensureAuthDir, TUNNEL_STATE_PATH } = require('./utils/authState');

/**
 * Ensures report and log directories exist before test execution.
 */
module.exports = async function globalSetup() {
  const directories = [
    PATHS.REPORTS,
    PATHS.ALLURE_RESULTS,
    PATHS.ALLURE_REPORT,
    PATHS.PLAYWRIGHT_HTML,
    PATHS.LOGS,
    PATHS.SCREENSHOTS,
    PATHS.SECURITY,
    PATHS.SECURITY_SCREENSHOTS
  ];

  directories.forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });

  ensureAuthDir();

  if (DevTunnelHelper.isDevTunnelHost(envConfig.baseURL)) {
    try {
      const browser = await chromium.launch();
      const context = await browser.newContext(getContextPermissionOptions());
      await grantBrowserPermissions(context, { extraUrl: envConfig.loginUrl });
      await DevTunnelHelper.addTunnelConsentCookie(context, envConfig.baseURL);
      await context.storageState({ path: TUNNEL_STATE_PATH });
      await browser.close();
    } catch (error) {
      console.warn(`Dev tunnel cookie pre-setup skipped: ${error.message}`);
    }
  }

  if (process.env.ENABLE_EMAIL_REPORT !== 'false' && !EmailSender.isEmailConfigured()) {
    const status = EmailSender.getConfigurationStatus();
    console.warn('\n⚠ Email reports are enabled but SMTP is not configured.');
    console.warn(`  ${status.reason}`);
    console.warn('  Reports will generate locally but will NOT email until MAIL_APP_PASSWORD is set.');
    console.warn('  Run: npm run email:verify   See: EMAIL_SETUP.md\n');
  }
};
