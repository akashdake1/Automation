const { test: base, expect } = require('./testFixtures');
const AddonPage = require('../pages/AddonPage');
const { ensureAuthenticated } = require('../utils/loginHelper');

const test = base.extend({
  autoAuthenticate: [false, { option: true }],

  page: async ({ page }, use) => {
    await ensureAuthenticated(page, { parallelIndex: 0 });
    await use(page);
  },

  addonPage: async ({ page }, use) => {
    const addonPage = new AddonPage(page);
    await addonPage.dismissToasts();
    if (!page.isClosed()) {
      await addonPage.closeAddonFormIfOpen().catch(() => {});
    }
    await use(addonPage);
    if (!page.isClosed()) {
      await addonPage.closeAddonFormIfOpen().catch(() => {});
    }
  }
});

module.exports = { test, expect };
