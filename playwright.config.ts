const fs = require('fs');
const path = require('path');
const { defineConfig, devices } = require('@playwright/test');
const config = require('./config/env.config');
const { PATHS } = require('./config/constants');

const { AUTH_STATE_PATH, TUNNEL_STATE_PATH, resolveStorageStatePath } = require('./utils/authState');
const { resolveWorkerCount, resolveFullyParallel, isSingleSessionMode } = require('./utils/parallelAuth');
const { getContextPermissionOptions } = require('./utils/browserPermissions');
const tunnelStorageState = fs.existsSync(TUNNEL_STATE_PATH) ? TUNNEL_STATE_PATH : undefined;

const browserProjects = {
  chromium: { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  firefox: { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  webkit: { name: 'webkit', use: { ...devices['Desktop Safari'] } }
};

const activeProjects = config.browsers
  .filter((browser) => browserProjects[browser])
  .map((browser) => browserProjects[browser]);

// Single-account apps invalidate other sessions on login — default to 1 worker.
const singleSession = isSingleSessionMode();
const workerCount = resolveWorkerCount(config.workers);
const fullyParallel = resolveFullyParallel(config.fullyParallel);

const sharedStorageState = resolveStorageStatePath('shared') || tunnelStorageState;

function requestedWorkersFromEnv() {
  return parseInt(process.env.WORKERS, 10) || 1;
}

function buildProjects() {
  const projects = (activeProjects.length > 0 ? activeProjects : [browserProjects.chromium]).map(
    (project, index) => {
      const base = {
        ...project,
        use: {
          ...project.use,
          // Shared auth only in single-session mode; parallel mode authenticates per worker in fixtures.
          storageState: singleSession ? sharedStorageState : undefined
        }
      };

      // With one account, run browser projects one after another to avoid cross-browser login races.
      if (singleSession && index > 0) {
        base.dependencies = [activeProjects[index - 1]?.name || browserProjects.chromium.name];
      }

      return base;
    }
  );

  return projects;
}

if (singleSession) {
  const requestedWorkers = parseInt(process.env.WORKERS, 10);
  if (Number.isFinite(requestedWorkers) && requestedWorkers > 1) {
    console.warn(
      `[playwright] WORKERS=${requestedWorkers} ignored — SINGLE_SESSION=true allows only 1 worker. ` +
        'For parallel cross-browser use: npm run test:parallel:multi-account:cross-browser'
    );
  }
  console.log(
    '[playwright] SINGLE_SESSION=true — workers=1, browsers run serially, one shared login account'
  );
} else {
  const { getCredentialPool } = require('./utils/credentialPool');
  const accounts = getCredentialPool().map((entry) => entry.username).join(', ');
  console.log(
    `[playwright] Parallel multi-account mode — workers=${workerCount}, accounts: ${accounts}`
  );
  if (workerCount < requestedWorkersFromEnv()) {
    console.warn(
      `[playwright] WORKERS capped at ${workerCount} (one account per worker). Add more users to parallelUserPool to scale.`
    );
  }
}

module.exports = defineConfig({
  testDir: './tests',
  globalSetup: require.resolve('./global-setup'),
  globalTeardown: require.resolve('./global-teardown'),
  // 0 = never stop the run early; every test executes even after failures.
  maxFailures: 0,
  timeout: singleSession ? config.timeout : Math.max(config.timeout, 120000),
  expect: { timeout: config.actionTimeout },
  retries: config.retries,
  fullyParallel,
  workers: workerCount,
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['html', { outputFolder: PATHS.PLAYWRIGHT_HTML, open: 'never' }],
    ['allure-playwright', { outputFolder: PATHS.ALLURE_RESULTS }]
  ],

  use: {
    baseURL: config.baseURL,
    storageState: singleSession ? sharedStorageState : undefined,
    headless: config.headless,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: config.actionTimeout,
    navigationTimeout: config.navigationTimeout,
    ...getContextPermissionOptions(),
    launchOptions: {
      slowMo: parseInt(process.env.SLOW_MO, 10) || 0
    }
  },

  projects: buildProjects(),

  grep: config.grepTag ? new RegExp(config.grepTag) : undefined,

  outputDir: 'test-results'
});
