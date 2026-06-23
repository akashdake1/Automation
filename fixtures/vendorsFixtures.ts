const { test: base, expect } = require('./testFixtures');
const VendorsPage = require('../pages/VendorsPage');
const { ensureAuthenticated } = require('../utils/loginHelper');

const test = base.extend({
  autoAuthenticate: [false, { option: true }],

  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  vendorsPage: async ({ page }, use) => {
    const vendorsPage = new VendorsPage(page);
    await vendorsPage.dismissToasts();
    if (!page.isClosed()) {
      await vendorsPage.closeVendorFormIfOpen().catch(() => {});
    }
    await use(vendorsPage);
    if (!page.isClosed()) {
      await vendorsPage.closeVendorFormIfOpen().catch(() => {});
    }
  }
});

module.exports = { test, expect };
