const BasePage = require('../BasePage');
const DevTunnelHelper = require('../../utils/devTunnelHelper');
const securityConfig = require('../../config/security.config');
const logger = require('../../utils/logger');

const ROUTE_MARKERS = {
  '/roles': /add role/i,
  '/users': /add user/i,
  '/gpl/publishers': /add new/i,
  '/logs': /logs/i
};

class SecurityAuthorizationPage extends BasePage {
  constructor(page) {
    super(page);
    this.profileMenu = page.getByRole('button', { name: /user profile menu/i });
    this.loginEmail = page.getByRole('textbox', { name: /^email$/i });
  }

  async isAuthenticated() {
    return this.profileMenu.isVisible().catch(() => false);
  }

  async clearBrowserSession() {
    await this.page.context().clearCookies();
    await this.page.goto(securityConfig.baseURL, {
      waitUntil: 'domcontentloaded',
      timeout: 45000
    });
    await DevTunnelHelper.handleConsentPageIfPresent(this.page);
    await this.page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    }).catch((error) => {
      logger.warn(`clearBrowserSession storage clear skipped: ${error.message}`);
    });
  }

  getRouteMarker(route) {
    const path = route.replace(securityConfig.baseURL, '');
    const entry = Object.entries(ROUTE_MARKERS).find(([key]) => path.startsWith(key));
    return entry ? entry[1] : null;
  }

  async waitForAuthGate(marker, options: any = {}) {
    if (options.skipIfAuthenticated && (await this.isAuthenticated())) {
      return;
    }

    const gateLocators = [this.loginEmail, this.profileMenu];
    if (marker) {
      gateLocators.push(this.page.getByRole('button', { name: marker }));
    }

    const timeout = options.timeout ?? 8000;
    await Promise.race(
      gateLocators.map((locator) =>
        locator.waitFor({ state: 'visible', timeout }).then(() => true)
      )
    ).catch(() => {});
  }

  async probeProtectedRoutes(routes = securityConfig.protectedRoutes) {
    const results = [];
    const sessionAuthenticated = await this.isAuthenticated();

    for (const route of routes) {
      const url = route.startsWith('http') ? route : `${securityConfig.baseURL}${route}`;
      const marker = this.getRouteMarker(route);
      let response;

      try {
        response = await this.page.goto(url, {
          waitUntil: 'domcontentloaded',
          timeout: 30000
        });
      } catch (error) {
        results.push({
          route,
          status: 0,
          blocked: true,
          sensitiveDataExposed: false,
          error: error.message
        });
        continue;
      }

      if (!sessionAuthenticated) {
        await DevTunnelHelper.handleConsentPageIfPresent(this.page, { timeout: 3000 });
      }
      await this.waitForAuthGate(marker, {
        skipIfAuthenticated: sessionAuthenticated,
        timeout: sessionAuthenticated ? 3000 : 8000
      });

      const status = response?.status() || 0;
      const finalUrl = this.page.url();
      const body = await this.page.content();
      const onTunnelConsent = await DevTunnelHelper.isConsentPageVisible(this.page);
      const loginVisible = await this.loginEmail.isVisible().catch(() => false);
      const profileVisible = await this.isAuthenticated();
      const redirectedToLogin = /login/i.test(finalUrl) || loginVisible;
      const showsForbidden = /forbidden|unauthorized|access denied|not authorized/i.test(body);

      let protectedContentVisible = false;
      if (marker) {
        protectedContentVisible = await this.page
          .getByRole('button', { name: marker })
          .isVisible()
          .catch(() => false);
      }

      const blocked =
        onTunnelConsent ||
        redirectedToLogin ||
        showsForbidden ||
        status === 401 ||
        status === 403 ||
        (!profileVisible && !protectedContentVisible);

      const sensitiveDataExposed =
        !onTunnelConsent &&
        !redirectedToLogin &&
        !showsForbidden &&
        (protectedContentVisible || profileVisible);

      results.push({
        route,
        status,
        finalUrl,
        blocked,
        sensitiveDataExposed,
        profileVisible,
        protectedContentVisible
      });
      logger.info(
        `RBAC probe ${route}: status=${status} blocked=${blocked} profile=${profileVisible} protectedUi=${protectedContentVisible}`
      );
    }

    return results;
  }

  async probeApiEndpoints(endpoints) {
    const results = [];
    for (const endpoint of endpoints) {
      const response = await this.page.request.get(endpoint).catch((error) => ({
        ok: () => false,
        status: () => 0,
        text: async () => error.message
      }));
      const status = typeof response.status === 'function' ? response.status() : 0;
      const body = await (response.text?.() || Promise.resolve(''));
      results.push({
        endpoint,
        status,
        unauthorized: status === 401 || status === 403,
        exposesData: status === 200 && body.length > 0 && !/unauthorized|forbidden/i.test(body)
      });
    }
    return results;
  }

  async clearSessionAndProbe(route) {
    await this.clearBrowserSession();
    return this.probeProtectedRoutes([route]);
  }
}

module.exports = SecurityAuthorizationPage;
