const fs = require('fs');
const path = require('path');
const { getContextPermissionOptions, grantBrowserPermissions } = require('./browserPermissions');

const AUTH_DIR = path.join(__dirname, '..', 'playwright', '.auth');
const AUTH_STATE_PATH = path.join(AUTH_DIR, 'user.json');
const TUNNEL_STATE_PATH = path.join(AUTH_DIR, 'devtunnel.json');

function getAuthStatePath(shardId = 'shared') {
  if (!shardId || shardId === 'shared') {
    return AUTH_STATE_PATH;
  }
  return path.join(AUTH_DIR, `user-${shardId}.json`);
}

function authStateExistsForShard(shardId = 'shared') {
  return fs.existsSync(getAuthStatePath(shardId));
}

function ensureAuthDir() {
  if (!fs.existsSync(AUTH_DIR)) {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
  }
}

function authStateExists() {
  return fs.existsSync(AUTH_STATE_PATH);
}

function readAuthState(filePath = AUTH_STATE_PATH) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function saveAuthStateFromContext(context, filePath = AUTH_STATE_PATH) {
  ensureAuthDir();
  await context.storageState({ path: filePath });
}

async function applyAuthStateToContext(context, filePath = AUTH_STATE_PATH) {
  const state = readAuthState(filePath);
  if (!state) {
    return false;
  }

  if (state.cookies?.length) {
    await context.addCookies(state.cookies);
  }

  if (state.origins?.length) {
    const page = context.pages()[0] || (await context.newPage());
    const createdPage = context.pages().length === 0;

    for (const origin of state.origins) {
      if (!origin.origin || !origin.localStorage?.length) {
        continue;
      }

      await page.goto(origin.origin, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await page
        .evaluate((items) => {
          for (const item of items) {
            localStorage.setItem(item.name, item.value);
          }
        }, origin.localStorage)
        .catch(() => {});
    }

    if (createdPage) {
      await page.close().catch(() => {});
    }
  }

  return true;
}

function resolveStorageStatePath(shardId = 'shared') {
  const shardPath = getAuthStatePath(shardId);
  if (fs.existsSync(shardPath)) {
    return shardPath;
  }
  if (shardId === 'shared' && authStateExists()) {
    return AUTH_STATE_PATH;
  }
  if (fs.existsSync(TUNNEL_STATE_PATH)) {
    return TUNNEL_STATE_PATH;
  }
  return undefined;
}

/**
 * browser.newPage() does NOT inherit playwright.config storageState.
 * Always create a context with saved auth before opening pages in beforeAll hooks.
 */
async function createAuthenticatedContext(browser, options: any = {}) {
  const { isSingleSessionMode } = require('./credentialPool');
  const shardId = options.shardId || 'shared';
  const authPath = resolveStorageStatePath(shardId);
  const tunnelOnly =
    !authPath && !isSingleSessionMode() && fs.existsSync(TUNNEL_STATE_PATH);

  if (!authPath && !tunnelOnly) {
    if (isSingleSessionMode()) {
      throw new Error(
        `Auth state file is missing for shard "${shardId}". Run tests with ensureAuthenticated first.`
      );
    }
  }

  const { shardId: _shardId, ...contextOptions } = options;
  const context = await browser.newContext({
    storageState: authPath || (tunnelOnly ? TUNNEL_STATE_PATH : undefined),
    ...getContextPermissionOptions(),
    ...contextOptions
  });
  await grantBrowserPermissions(context);
  return context;
}

async function createAuthenticatedPage(browser, options: any = {}) {
  const envConfig = require('../config/env.config');
  const DevTunnelHelper = require('./devTunnelHelper');
  const shardId = options.shardId || 'shared';
  const context = await createAuthenticatedContext(browser, options);
  const page = await context.newPage();
  await restoreSessionOnPage(page, envConfig.baseURL, DevTunnelHelper, shardId);
  return { context, page };
}

async function restoreSessionOnPage(page, baseUrl, DevTunnelHelper, shardId = 'shared') {
  const state = readAuthState(getAuthStatePath(shardId));
  if (!state) {
    return false;
  }

  const origin =
    state.origins?.[0]?.origin || String(baseUrl).replace(/\/login\/?$/i, '').replace(/\/$/, '');

  await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await DevTunnelHelper.handleConsentPageIfPresent(page);

  const originState =
    state.origins?.find((entry) => entry.origin === origin) || state.origins?.[0];
  if (originState?.localStorage?.length) {
    await page
      .evaluate((items) => {
        for (const { name, value } of items) {
          localStorage.setItem(name, value);
        }
      }, originState.localStorage)
      .catch(() => {});
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  }

  return true;
}

module.exports = {
  AUTH_DIR,
  AUTH_STATE_PATH,
  TUNNEL_STATE_PATH,
  getAuthStatePath,
  authStateExistsForShard,
  ensureAuthDir,
  authStateExists,
  readAuthState,
  saveAuthStateFromContext,
  applyAuthStateToContext,
  resolveStorageStatePath,
  createAuthenticatedContext,
  createAuthenticatedPage,
  restoreSessionOnPage
};
