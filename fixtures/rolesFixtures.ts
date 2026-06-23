const { test: base, expect } = require('./testFixtures');
const RoleManagementPage = require('../pages/RoleManagementPage');
const { ensureAuthenticated } = require('../utils/loginHelper');

const test = base.extend({
  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  rolesPage: async ({ page }, use) => {
    const rolesPage = new RoleManagementPage(page);
    await rolesPage.dismissToasts?.().catch(() => {});
    await use(rolesPage);
  }
});

module.exports = { test, expect };
