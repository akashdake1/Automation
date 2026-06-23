// @ts-nocheck
const LoginPage = require('../pages/LoginPage');
const DevTunnelHelper = require('./devTunnelHelper');
const envConfig = require('../config/env.config');
const Credentials = require('./credentials');
const logger = require('./logger');
const {
  saveAuthStateFromContext,
  authStateExists,
  authStateExistsForShard,
  getAuthStatePath,
  ensureAuthDir,
  applyAuthStateToContext,
  restoreSessionOnPage
} = require('./authState');
const { withLoginLock, getLoginLockKeyForUser } = require('./loginMutex');
const { getAuthContext } = require('./parallelAuth');
const { isSingleSessionMode } = require('./credentialPool');
const { getWorkerSlot } = require('./workerIndex');
const { grantBrowserPermissions } = require('./browserPermissions');

const SESSION_CONFLICT_PATTERN = /signed in.*another device|another device/i;

function isPageUsable(page) {
  return page && !page.isClosed();
}

async function dismissSessionConflictToast(page) {
  const conflict = page.getByText(SESSION_CONFLICT_PATTERN).first();
  if (!(await conflict.isVisible().catch(() => false))) {
    return false;
  }

  logger.warn('Session conflict toast detected — dismissing');
  await page.keyboard.press('Escape').catch(() => {});
  await page
    .locator('[data-sonner-toast] button, [data-sonner-toast] [aria-label="Close"]')
    .first()
    .click({ force: true })
    .catch(() => {});
  return true;
}

async function assertNoSessionConflictToast(page) {
  const conflict = page.getByText(SESSION_CONFLICT_PATTERN).first();
  if (await conflict.isVisible().catch(() => false)) {
    if (isSingleSessionMode()) {
      throw new Error(
        'Session conflict: account signed in on another device. Use WORKERS=1 SINGLE_SESSION=true, or enable parallel multi-account mode with TEST_USER_KEYS.'
      );
    }
    throw new Error(
      'Session conflict for this worker account. Ensure each parallel worker uses a unique user via TEST_USER_KEYS.'
    );
  }
}

async function isAuthenticated(page) {
  if (!isPageUsable(page)) {
    return false;
  }

  const profileMenu = page.getByRole('button', { name: /user profile menu/i });
  if (await profileMenu.isVisible().catch(() => false)) {
    return true;
  }

  if (page.url().includes('/login')) {
    return false;
  }

  try {
    await page.goto(envConfig.baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await DevTunnelHelper.handleConsentPageIfPresent(page);
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  } catch {
    return false;
  }

  await dismissSessionConflictToast(page);

  if (page.url().includes('/login')) {
    return false;
  }

  return profileMenu.isVisible({ timeout: 5000 }).catch(() => false);
}

async function tryReuseSavedAuth(page, shardId = 'shared') {
  if (!authStateExistsForShard(shardId) || !isPageUsable(page)) {
    return false;
  }

  const authPath = getAuthStatePath(shardId);
  await restoreSessionOnPage(page, envConfig.baseURL, DevTunnelHelper, shardId);
  if (await isAuthenticated(page)) {
    logger.info(`Authenticated via saved storage state (${shardId})`);
    return true;
  }

  await applyAuthStateToContext(page.context(), authPath);
  await restoreSessionOnPage(page, envConfig.baseURL, DevTunnelHelper, shardId);
  return isAuthenticated(page);
}

async function waitForAuthenticatedShell(page, timeout = 30000) {
  const profileMenu = page.getByRole('button', { name: /user profile menu/i });
  await profileMenu.waitFor({ state: 'visible', timeout });
  logger.info('Authenticated — user profile menu is visible');
}

async function persistFirebaseTokenForAutomation(page) {
  const saved = await page
    .evaluate(async () => {
      const readJwtFromObject = (value) => {
        if (!value || typeof value !== 'object') {
          return null;
        }
        return (
          value.stsTokenManager?.accessToken ||
          value.accessToken ||
          value.idToken ||
          null
        );
      };

      const readFromIndexedDb = () =>
        new Promise((resolve) => {
          const openRequest = indexedDB.open('firebaseLocalStorageDb');
          openRequest.onerror = () => resolve(null);
          openRequest.onsuccess = () => {
            const db = openRequest.result;
            if (!db.objectStoreNames.contains('firebaseLocalStorage')) {
              resolve(null);
              return;
            }
            const tx = db.transaction('firebaseLocalStorage', 'readonly');
            const store = tx.objectStore('firebaseLocalStorage');
            const getAll = store.getAll();
            getAll.onerror = () => resolve(null);
            getAll.onsuccess = () => {
              for (const row of getAll.result || []) {
                try {
                  const payload =
                    typeof row?.value === 'string' ? JSON.parse(row.value) : row?.value;
                  const token = readJwtFromObject(payload);
                  if (token) {
                    resolve(token);
                    return;
                  }
                } catch {
                  // continue
                }
              }
              resolve(null);
            };
          };
        });

      for (let attempt = 0; attempt < 8; attempt += 1) {
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = localStorage.key(i);
          if (!key) {
            continue;
          }
          const raw = localStorage.getItem(key);
          if (raw?.startsWith('eyJ')) {
            localStorage.setItem('auth:idToken', raw);
            return raw;
          }
          if (key.includes('firebase')) {
            try {
              const token = readJwtFromObject(JSON.parse(raw));
              if (token) {
                localStorage.setItem('auth:idToken', token);
                return token;
              }
            } catch {
              // continue
            }
          }
        }

        const indexedToken = await readFromIndexedDb();
        if (indexedToken) {
          localStorage.setItem('auth:idToken', indexedToken);
          return indexedToken;
        }

        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      return null;
    })
    .catch(() => null);

  if (saved) {
    logger.info('Cached Firebase auth token for session keep-alive');
  }
}

async function performLogin(page, { credentials, shardId = 'shared' } = {}) {
  if (!isPageUsable(page)) {
    throw new Error('Cannot login — browser page/context is closed');
  }

  const loginPage = new LoginPage(page);
  const creds = credentials || Credentials.getValidUser();
  const authPath = getAuthStatePath(shardId);

  await grantBrowserPermissions(page.context(), { extraUrl: envConfig.loginUrl });
  await DevTunnelHelper.addTunnelConsentCookie(page.context(), envConfig.loginUrl);
  await loginPage.navigateToLoginPage();
  await loginPage.login(creds.username, creds.password, { rememberMe: true });
  await page.waitForLoadState('domcontentloaded').catch(() => {});

  if (await dismissSessionConflictToast(page)) {
    if (await tryReuseSavedAuth(page, shardId)) {
      return { loginPage, credentials: creds };
    }
    logger.warn(`Session conflict during login for ${creds.username} — retrying after reload`);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    if (await isAuthenticated(page)) {
      await saveAuthStateFromContext(page.context(), authPath);
      return { loginPage, credentials: creds };
    }
  }

  if (page.url().includes('/login')) {
    await page.waitForURL(/\/(?!login)/, { timeout: 30000 }).catch(() => {});
  }

  await waitForAuthenticatedShell(page);
  await persistFirebaseTokenForAutomation(page);

  const extendSessionBtn = page.getByRole('button', {
    name: /keep you logged in for 30 days/i
  });
  if (await extendSessionBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await extendSessionBtn.click({ force: true }).catch(() => {});
    logger.info('Extended session via 30-day login option');
  }

  await saveAuthStateFromContext(page.context(), authPath);
  logger.info(`Saved auth state for shard "${shardId}" (${creds.username})`);
  return { loginPage, credentials: creds };
}

/**
 * Runs once in auth.setup.js — the only place that performs a real login.
 */
async function setupGlobalAuth(page) {
  ensureAuthDir();
  const authPath = getAuthStatePath('shared');

  return withLoginLock(async () => {
    if (await isAuthenticated(page)) {
      logger.info('Setup page already authenticated');
    } else {
      logger.info('Creating shared auth session for all test workers');
      await performLogin(page, { shardId: 'shared' });
    }

    await saveAuthStateFromContext(page.context(), authPath);
    return { loginPage: new LoginPage(page), credentials: Credentials.getValidUser() };
  }, { lockKey: 'shared' });
}

/**
 * Verifies the page is authenticated using saved session state.
 * In single-session mode only one login runs at a time (global lock).
 * In parallel mode each worker uses its own account + auth shard.
 */
async function ensureAuthenticated(page, { parallelIndex } = {}) {
  if (!isPageUsable(page)) {
    throw new Error('Cannot authenticate — browser page/context is closed');
  }

  await grantBrowserPermissions(page.context(), { extraUrl: envConfig.loginUrl });

  const workerSlot = parallelIndex ?? getWorkerSlot();
  const { shardId, credentials, singleSession } = getAuthContext(workerSlot);
  const authPath = getAuthStatePath(shardId);
  const lockKey = singleSession ? 'shared' : getLoginLockKeyForUser(credentials.username);

  if (await isAuthenticated(page)) {
    await persistFirebaseTokenForAutomation(page);
    await assertNoSessionConflictToast(page);
    logger.info('Already authenticated — skipping login and auth state restore');
    return { loginPage: new LoginPage(page), credentials };
  }

  if (authStateExistsForShard(shardId)) {
    await restoreSessionOnPage(page, envConfig.baseURL, DevTunnelHelper, shardId);
  }

  if (await isAuthenticated(page)) {
    await persistFirebaseTokenForAutomation(page);
    await assertNoSessionConflictToast(page);
    logger.info(`Authenticated via saved storage state (${credentials.username})`);
    return { loginPage: new LoginPage(page), credentials };
  }

  if (await tryReuseSavedAuth(page, shardId)) {
    await assertNoSessionConflictToast(page);
    return { loginPage: new LoginPage(page), credentials };
  }

  return withLoginLock(
    async () => {
      if (await tryReuseSavedAuth(page, shardId)) {
        await assertNoSessionConflictToast(page);
        return { loginPage: new LoginPage(page), credentials };
      }
      if (await isAuthenticated(page)) {
        await assertNoSessionConflictToast(page);
        return { loginPage: new LoginPage(page), credentials };
      }

      if (singleSession) {
        logger.info('Performing serialized login (single-session mode)');
      } else {
        logger.info(
          `Performing login for worker slot ${workerSlot} (${credentials.username}, shard ${shardId})`
        );
      }

      const result = await performLogin(page, { credentials, shardId });
      await assertNoSessionConflictToast(page);
      return result;
    },
    { lockKey }
  );
}

/** @deprecated Use ensureAuthenticated — never performs a fresh login. */
async function loginToApp(page, options: any = {}) {
  return ensureAuthenticated(page, options);
}

module.exports = {
  loginToApp,
  ensureAuthenticated,
  setupGlobalAuth,
  isAuthenticated,
  waitForAuthenticatedShell,
  dismissSessionConflictToast,
  assertNoSessionConflictToast,
  persistFirebaseTokenForAutomation
};
