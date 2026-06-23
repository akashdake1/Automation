const crypto = require('crypto');
const path = require('path');
const Credentials = require('./credentials');
const DataReader = require('./dataReader');
const { PATHS, FILES } = require('../config/constants');
const logger = require('./logger');

function isSingleSessionMode() {
  if (process.env.SINGLE_SESSION === 'false') {
    return false;
  }
  if (process.env.SINGLE_SESSION === 'true') {
    return true;
  }
  // Auto-enable multi-account when multiple workers are requested and pool has >1 user.
  const requestedWorkers = parseInt(process.env.WORKERS, 10);
  if (Number.isFinite(requestedWorkers) && requestedWorkers > 1) {
    const poolKeys = loadDefaultPoolKeys();
    if (poolKeys.length > 1) {
      return false;
    }
  }
  return true;
}

function loadUserKeysFromEnv() {
  const raw = process.env.TEST_USER_KEYS || process.env.PARALLEL_USER_KEYS || '';
  return raw
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean);
}

function loadDefaultPoolKeys() {
  const keys = loadUserKeysFromEnv();
  if (keys.length > 0) {
    return keys;
  }

  const users = DataReader.getTestData(path.join(PATHS.TEST_DATA, FILES.USERS));
  if (Array.isArray(users.parallelUserPool) && users.parallelUserPool.length > 0) {
    return users.parallelUserPool;
  }

  const discovered = ['loginUser', 'playwrightTestUser', 'recordToolUser'].filter((key) => users[key]);

  const unique = [];
  const seen = new Set();
  for (const key of discovered) {
    const creds = Credentials.getUserByKey(key);
    const id = `${creds.username}`.toLowerCase();
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    unique.push(key);
  }

  return unique.length > 0 ? unique : ['loginUser'];
}

let cachedPool = null;

function getCredentialPool() {
  if (cachedPool) {
    return cachedPool;
  }

  const keys = isSingleSessionMode() ? [loadDefaultPoolKeys()[0]] : loadDefaultPoolKeys();
  cachedPool = keys.map((key) => ({
    key,
    ...Credentials.getUserByKey(key)
  }));

  if (!isSingleSessionMode() && cachedPool.length < 2) {
    logger.warn(
      'Parallel auth requires multiple accounts. Set parallelUserPool in users.json or TEST_USER_KEYS=loginUser,playwrightTestUser,recordToolUser'
    );
  }

  return cachedPool;
}

function getPoolSize() {
  return getCredentialPool().length;
}

function getCredentialsForParallelIndex(parallelIndex = 0) {
  const pool = getCredentialPool();
  const index = Math.abs(parallelIndex) % pool.length;
  return pool[index];
}

function getShardId(parallelIndex = 0) {
  if (isSingleSessionMode()) {
    return 'shared';
  }
  return `worker-${parallelIndex % getPoolSize()}`;
}

function hashUsername(username) {
  return crypto.createHash('sha1').update(String(username).toLowerCase()).digest('hex').slice(0, 12);
}

module.exports = {
  isSingleSessionMode,
  getCredentialPool,
  getPoolSize,
  getCredentialsForParallelIndex,
  getShardId,
  hashUsername
};
