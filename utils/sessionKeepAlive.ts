const logger = require('./logger');
const { persistFirebaseTokenForAutomation } = require('./loginHelper');

const PULSE_INTERVAL_MS = parseInt(process.env.SESSION_PULSE_MS, 10) || 60_000;
const API_BASE = process.env.API_BASE_URL || 'https://api.guestpostlinks.dev';

class SessionKeepAlive {
  page;
  timer;
  pulseCount;

  constructor(page) {
    this.page = page;
    this.timer = null;
    this.pulseCount = 0;
  }

  start() {
    if (this.timer || !this.page || this.page.isClosed()) {
      return;
    }

    this.pulse().catch(() => {});
    this.timer = setInterval(() => {
      this.pulse().catch(() => {});
    }, PULSE_INTERVAL_MS);

    logger.info(`Session keep-alive started (every ${PULSE_INTERVAL_MS / 1000}s)`);
  }

  async stop() {
    if (!this.timer) {
      return;
    }
    clearInterval(this.timer);
    this.timer = null;
    logger.info('Session keep-alive stopped');
  }

  async pulse() {
    if (!this.page || this.page.isClosed()) {
      await this.stop();
      return false;
    }

    if (this.page.url().includes('/login')) {
      logger.warn('Session keep-alive: page is on login — session expired');
      return false;
    }

    await persistFirebaseTokenForAutomation(this.page).catch(() => {});

    const auth = await this.page.evaluate(async () => {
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

      const readAuthToken = async () => {
        const cached = localStorage.getItem('auth:idToken');
        if (cached?.startsWith('eyJ')) {
          return cached;
        }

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
          if (key.includes('firebase') || key.includes('auth')) {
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

        return new Promise((resolve) => {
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
                    localStorage.setItem('auth:idToken', token);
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
      };

      const token = await readAuthToken();
      return {
        token,
        sessionId: localStorage.getItem('auth:sessionId')
      };
    });

    let result: any = { ok: false, reason: auth?.token ? 'missing-session' : 'missing-token' };

    if (auth?.token) {
      try {
        const registerHeaders = {
          accept: '*/*',
          'content-type': 'application/json',
          'authorization-token': auth.token
        };
        if (auth.sessionId) {
          registerHeaders['x-session-id'] = auth.sessionId;
        }

        const registerRes = await this.page.request.post(`${API_BASE}/v2/auth/session/register`, {
          headers: registerHeaders,
          data: {}
        });

        if (registerRes.ok()) {
          const body = await registerRes.json().catch(() => ({}));
          const newSessionId = body?.data?.sessionId;
          if (newSessionId) {
            await this.page.evaluate((sessionId) => {
              localStorage.setItem('auth:sessionId', sessionId);
            }, newSessionId);
          }
          result = {
            ok: true,
            action: 'session/register',
            sessionId: newSessionId || auth.sessionId
          };
        } else {
          result = {
            ok: false,
            reason: `register-http-${registerRes.status()}`,
            action: 'session/register'
          };
        }
      } catch (error) {
        result = { ok: false, reason: `register-error-${error.message}` };
      }
    }

    if (!result.ok && auth?.token && auth?.sessionId) {
      try {
        const overviewRes = await this.page.request.get(`${API_BASE}/v2/general/user/me/overview`, {
          headers: {
            accept: 'application/json',
            'authorization-token': auth.token,
            'x-session-id': auth.sessionId
          }
        });
        result = { ok: overviewRes.ok(), action: 'overview', status: overviewRes.status() };
      } catch {
        result = { ok: false };
      }
    }

    this.pulseCount += 1;
    if (result?.ok) {
      logger.info(
        `Session keep-alive pulse #${this.pulseCount} OK (${result.action}${result.sessionId ? `, session=${String(result.sessionId).slice(0, 8)}…` : ''})`
      );
    } else {
      logger.warn(
        `Session keep-alive pulse #${this.pulseCount} failed${result?.reason ? ` (${result.reason})` : ''}${result?.status ? ` [HTTP ${result.status}]` : ''}`
      );
    }
    return result?.ok === true;
  }
}

async function withSessionKeepAlive(page, fn) {
  const keeper = new SessionKeepAlive(page);
  keeper.start();
  try {
    return await fn();
  } finally {
    await keeper.stop();
  }
}

module.exports = { SessionKeepAlive, withSessionKeepAlive, API_BASE };
