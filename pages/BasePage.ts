const logger = require('../utils/logger');
const { CommonUtils } = require('../utils/commonUtils');
const DevTunnelHelper = require('../utils/devTunnelHelper');
const { PATHS } = require('../config/constants');
const path = require('path');

/**
 * Base Page — shared actions, dynamic waits, and retry-friendly interactions.
 */
class BasePage {
  page;

  constructor(page) {
    this.page = page;
  }

  locator(selector) {
    return this.page.locator(selector).first();
  }

  async click(selector) {
    await CommonUtils.retry(async () => {
      const element = this.locator(selector);
      await element.waitFor({ state: 'visible', timeout: 10000 });
      await element.scrollIntoViewIfNeeded();
      await element.click({ timeout: 10000 });
      logger.info(`Clicked: ${selector}`);
    });
  }

  async fill(selector, value) {
    await CommonUtils.retry(async () => {
      const element = this.locator(selector);
      await element.waitFor({ state: 'visible', timeout: 10000 });
      await element.scrollIntoViewIfNeeded();
      await element.click({ timeout: 10000 });
      await element.fill(String(value), { timeout: 10000 });
      logger.info(`Filled: ${selector}`);
    });
  }

  async waitFor(selector, options: any = {}) {
    const timeout = options.timeout || 10000;
    await this.page.locator(selector).first().waitFor({ state: 'visible', timeout });
    logger.info(`Visible: ${selector}`);
  }

  async getText(selector) {
    const text = await this.locator(selector).textContent();
    logger.info(`Text from ${selector}`);
    return (text || '').trim();
  }

  async isVisible(selector) {
    try {
      return await this.locator(selector).isVisible();
    } catch (error) {
      logger.error(`Visibility check failed: ${selector}`);
      return false;
    }
  }

  async goto(urlPath = '/login') {
    await this.page.goto(urlPath);
    await DevTunnelHelper.handleConsentPageIfPresent(this.page);
    logger.info(`Navigated to: ${urlPath}`);
  }

  async takeScreenshot(name) {
    const filePath = path.join(PATHS.SCREENSHOTS, `${name}-${Date.now()}.png`);
    await this.page.screenshot({ path: filePath, fullPage: true });
    logger.info(`Screenshot saved: ${filePath}`);
    return filePath;
  }
}

module.exports = BasePage;
