const { test: base, expect } = require('./testFixtures');
const UserManagementPage = require('../pages/UserManagementPage');
const { ensureAuthenticated } = require('../utils/loginHelper');

const test = base.extend({
  autoAuthenticate: [false, { option: true }],

  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  usersPage: async ({ page }, use) => {
    const usersPage = new UserManagementPage(page);
    await usersPage.dismissToasts?.().catch(() => {});
    await use(usersPage);
  }
});

module.exports = { test, expect };
