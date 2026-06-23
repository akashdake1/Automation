const logger = require('./logger');

/**
 * Handles Microsoft Dev Tunnel first-visit consent ("Continue" button).
 * Shown once per tunnel when using *.devtunnels.ms URLs.
 */
class DevTunnelHelper {
  static isDevTunnelHost(url = '') {
    return /devtunnels\.ms/i.test(url);
  }

  static getTunnelHostname(url) {
    return new URL(url).hostname;
  }

  static getTunnelCookieValue(url) {
    const hostname = this.getTunnelHostname(url);
    const parts = hostname.split('.');
    if (parts.length >= 3) {
      return `${parts[0]}.${parts[1]}`;
    }
    return parts[0];
  }

  static async addTunnelConsentCookie(context, url, { timeoutMs = 15000 } = {}) {
    if (!this.isDevTunnelHost(url)) {
      return false;
    }

    const hostname = this.getTunnelHostname(url);
    const cookie = {
      name: 'tunnel_phishing_protection',
      value: this.getTunnelCookieValue(url),
      domain: hostname,
      path: '/',
      secure: true,
      sameSite: 'None'
    };

    await Promise.race([
      context.addCookies([cookie]),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error(`addCookies timed out after ${timeoutMs}ms`)), timeoutMs);
      })
    ]).catch((error) => {
      logger.warn(`Dev tunnel consent cookie skipped: ${error.message}`);
      return false;
    });

    return true;
  }

  static async isConsentPageVisible(page) {
    const url = page.url();
    if (!this.isDevTunnelHost(url)) {
      return false;
    }

    const continueVisible = await page
      .locator('#continue')
      .or(page.getByRole('button', { name: /^continue$/i }))
      .first()
      .isVisible()
      .catch(() => false);

    if (!continueVisible) {
      return false;
    }

    const tunnelCopy = await page
      .getByText(/developer tunnel|connect to a developer tunnel|devtunnels\.ms/i)
      .first()
      .isVisible()
      .catch(() => false);

    return tunnelCopy;
  }

  static async clickContinue(page) {
    const continueButton = page
      .locator('#continue')
      .or(page.getByRole('button', { name: /^continue$/i }))
      .first();

    const strategies = [
      () => continueButton.click({ timeout: 5000 }),
      () => continueButton.click({ force: true, timeout: 5000 }),
      () =>
        page.evaluate(() => {
          const btn = document.getElementById('continue');
          if (btn) btn.click();
        })
    ];

    let clicked = false;
    for (const strategy of strategies) {
      try {
        await strategy();
        clicked = true;
        break;
      } catch {
        // try next strategy
      }
    }

    if (!clicked) {
      throw new Error('Unable to click Dev Tunnel Continue button');
    }

    logger.info('Microsoft Dev Tunnel consent page: clicked Continue');
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.waitForTimeout(500);
    return true;
  }

  /**
   * Clicks Continue on Dev Tunnel warning if present.
   * @returns {Promise<boolean>} true if Continue was clicked
   */
  static async handleConsentPageIfPresent(page) {
    const url = page.url();

    if (!this.isDevTunnelHost(url)) {
      return false;
    }

    try {
      await this.addTunnelConsentCookie(page.context(), url);

      if (!(await this.isConsentPageVisible(page))) {
        return false;
      }

      return await this.clickContinue(page);
    } catch (error) {
      logger.warn(`Dev Tunnel consent handler skipped: ${error.message}`);
      return false;
    }
  }
}

module.exports = DevTunnelHelper;
