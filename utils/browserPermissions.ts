const envConfig = require('../config/env.config');
const logger = require('./logger');

const DEFAULT_GEOLOCATION = Object.freeze({
  latitude: 28.6139,
  longitude: 77.209,
  accuracy: 50
});

function collectPermissionOrigins(extraUrl) {
  const origins = new Set();
  const candidates = [envConfig.baseURL, envConfig.loginUrl, extraUrl];

  for (const raw of candidates) {
    if (!raw) {
      continue;
    }
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // ignore invalid URLs
    }
  }

  return [...origins];
}

function getContextPermissionOptions() {
  return {
    geolocation: DEFAULT_GEOLOCATION,
    permissions: ['geolocation', 'clipboard-read', 'clipboard-write']
  };
}

/**
 * Pre-grant geolocation so Chrome does not show "Know your location" during login.
 * Equivalent to choosing "Allow while visiting the site" before tests run.
 */
async function grantBrowserPermissions(context, { extraUrl }: any = {}) {
  await context.setGeolocation(DEFAULT_GEOLOCATION).catch(() => {});

  for (const origin of collectPermissionOrigins(extraUrl)) {
    await context
      .grantPermissions(['geolocation', 'clipboard-read', 'clipboard-write'], { origin })
      .catch((error) => {
        logger.warn(`Browser permission grant skipped for ${origin}: ${error.message}`);
      });
  }

  logger.info('Browser permissions pre-granted (geolocation, clipboard) for test context');
}

module.exports = {
  DEFAULT_GEOLOCATION,
  collectPermissionOrigins,
  grantBrowserPermissions,
  getContextPermissionOptions
};
