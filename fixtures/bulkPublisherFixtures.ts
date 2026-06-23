const { test: base, expect } = require('./testFixtures');
const BulkCreatePublisherWebsitePage = require('../pages/BulkCreatePublisherWebsitePage');
const { ensureAuthenticated } = require('../utils/loginHelper');

/**
 * Bulk tests run 5+ minutes — always use one shared account to avoid session churn.
 */
const test = base.extend({
  autoAuthenticate: [false, { option: true }],

  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  bulkPage: async ({ page }, use) => {
    const bulkPage = new BulkCreatePublisherWebsitePage(page);
    await bulkPage.dismissToasts();
    if (!page.isClosed()) {
      await bulkPage.closeBulkFormIfOpen().catch(() => {});
    }
    await use(bulkPage);
    if (!page.isClosed()) {
      await bulkPage.closeBulkFormIfOpen().catch(() => {});
    }
  }
});

module.exports = { test, expect };
