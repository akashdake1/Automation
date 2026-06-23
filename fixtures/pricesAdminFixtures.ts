const { test: base, expect } = require('./testFixtures');
const PricesAdminPage = require('../pages/PricesAdminPage');
const { ensureAuthenticated } = require('../utils/loginHelper');

const test = base.extend({
  autoAuthenticate: [false, { option: true }],

  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  pricesAdminPage: async ({ page }, use) => {
    const pricesAdminPage = new PricesAdminPage(page);
    await pricesAdminPage.dismissToasts();
    if (!page.isClosed()) {
      await pricesAdminPage.closePriceFormIfOpen().catch(() => {});
    }
    await use(pricesAdminPage);
    if (!page.isClosed()) {
      await pricesAdminPage.closePriceFormIfOpen().catch(() => {});
    }
  }
});

module.exports = { test, expect };
