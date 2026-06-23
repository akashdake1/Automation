const { test: base, expect } = require('./testFixtures');
const CategoryListPage = require('../pages/CategoryListPage');
const { ensureAuthenticated } = require('../utils/loginHelper');

const test = base.extend({
  autoAuthenticate: [false, { option: true }],

  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  categoryListPage: async ({ page }, use) => {
    const categoryListPage = new CategoryListPage(page);
    await categoryListPage.dismissToasts();
    if (!page.isClosed()) {
      await categoryListPage.closeCategoryFormIfOpen().catch(() => {});
    }
    await use(categoryListPage);
    if (!page.isClosed()) {
      await categoryListPage.closeCategoryFormIfOpen().catch(() => {});
    }
  }
});

module.exports = { test, expect };
