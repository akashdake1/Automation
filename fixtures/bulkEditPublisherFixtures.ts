const { test: base, expect } = require('./testFixtures');
const BulkEditPage = require('../pages/BulkEditPage');
const { ensureAuthenticated } = require('../utils/loginHelper');

/**
 * Bulk edit tests run long — use worker-0 shared account to avoid session churn.
 */
const test = base.extend({
  autoAuthenticate: [false, { option: true }],

  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  bulkEditPage: async ({ page }, use) => {
    const bulkEditPage = new BulkEditPage(page);
    await bulkEditPage.dismissToasts();
    if (!page.isClosed()) {
      await bulkEditPage.closeBulkUpdatePriceDialogIfOpen().catch(() => {});
      await bulkEditPage.closeBulkEditDrawerIfOpen().catch(() => {});
    }
    await use(bulkEditPage);
    if (!page.isClosed()) {
      await bulkEditPage.closeBulkUpdatePriceDialogIfOpen().catch(() => {});
      await bulkEditPage.closeBulkEditDrawerIfOpen().catch(() => {});
    }
  }
});

module.exports = { test, expect };
