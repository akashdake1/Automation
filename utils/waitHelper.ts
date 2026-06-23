const logger = require('./logger');

/**
 * Dynamic wait utilities for stable UI automation.
 */
class WaitHelper {
  page;

  constructor(page) {
    this.page = page;
  }

  async waitForVisible(locator, timeout = 10000) {
    const element = this.page.locator(locator).first();
    await element.waitFor({ state: 'visible', timeout });
    logger.info(`Element visible: ${locator}`);
    return element;
  }

  async waitForHidden(locator, timeout = 10000) {
    await this.page.locator(locator).first().waitFor({ state: 'hidden', timeout });
    logger.info(`Element hidden: ${locator}`);
  }

  async waitForPageReady(timeout = 15000) {
    await this.page.waitForLoadState('domcontentloaded', { timeout });
    await this.page.waitForLoadState('load', { timeout }).catch(() => {});
    await this.page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {
      logger.warn('networkidle not reached — continuing with DOM ready');
    });
  }

  async waitForNetworkIdle(timeout = 15000) {
    return this.waitForPageReady(timeout);
  }

  async waitForUrl(pattern, timeout = 15000) {
    await this.page.waitForURL(pattern, { timeout });
    logger.info(`URL matched pattern: ${pattern}`);
  }

  async waitForEnabled(locator, timeout = 10000) {
    const element = this.page.locator(locator).first();
    await element.waitFor({ state: 'visible', timeout });
    let elapsed = 0;
    const poll = 200;
    while (elapsed < timeout) {
      if (await element.isEnabled()) {
        return element;
      }
      await this.page.waitForTimeout(poll);
      elapsed += poll;
    }
    throw new Error(`Element not enabled within ${timeout}ms: ${locator}`);
  }
}

module.exports = WaitHelper;
