const { expect } = require('@playwright/test');
const { test: baseTest } = require('./baseTest');
const LoginPage = require('../pages/LoginPage');
const Credentials = require('../utils/credentials');
const { ensureAuthenticated } = require('../utils/loginHelper');
const logger = require('../utils/logger');

/**
 * Extended Playwright fixtures with page objects and authenticated session.
 */
const test = baseTest.extend({
  loginPage: async ({ page }, use) => {
    const loginPage = new LoginPage(page);
    await use(loginPage);
  },

  validUser: async ({}, use) => {
    await use(Credentials.getValidUser());
  },

  authenticatedPage: async ({ page, workerAuthSlot }, use) => {
    await ensureAuthenticated(page, { parallelIndex: workerAuthSlot });
    logger.info(`Authenticated session established via fixture (worker ${workerAuthSlot})`);
    await use(page);
  }
});

test.beforeEach(async ({}, testInfo) => {
  logger.info(`========== Test Started: ${testInfo.title} ==========`);
});

test.afterEach(async ({}, testInfo) => {
  logger.info(`========== Test Completed: ${testInfo.title} | Status: ${testInfo.status} ==========`);
});

module.exports = { test, expect };
