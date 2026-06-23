const { test: base } = require('@playwright/test');
const { ensureAuthenticated } = require('../utils/loginHelper');
const { setWorkerSlot } = require('../utils/workerIndex');
const { isSingleSessionMode } = require('../utils/credentialPool');
const { grantBrowserPermissions } = require('../utils/browserPermissions');

/**
 * Base test with per-worker slot so parallel auth maps parallelIndex 0/1/2 → distinct accounts.
 * Uses parallelIndex (stable worker slot), not workerIndex (changes when a worker restarts).
 */
const test = base.extend({
  autoAuthenticate: [true, { option: true }],

  context: async ({ context }, use) => {
    await grantBrowserPermissions(context);
    await use(context);
  },

  workerAuthSlot: [
    async ({}, use, workerInfo) => {
      const slot = workerInfo.parallelIndex;
      setWorkerSlot(slot);
      await use(slot);
    },
    { scope: 'worker' }
  ],

  page: async ({ page, workerAuthSlot, autoAuthenticate }, use) => {
    if (!isSingleSessionMode() && autoAuthenticate) {
      await ensureAuthenticated(page, { parallelIndex: workerAuthSlot });
    }
    await use(page);
  }
});

module.exports = { test };
