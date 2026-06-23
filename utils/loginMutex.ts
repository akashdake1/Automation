const fs = require('fs');
const path = require('path');
const { AUTH_DIR } = require('./authState');
const { hashUsername } = require('./credentialPool');

const LOCK_PATH = path.join(AUTH_DIR, 'login.lock');
const STALE_LOCK_MS = 120000;

function getLockPath(lockKey = 'global') {
  if (!lockKey || lockKey === 'global' || lockKey === 'shared') {
    return LOCK_PATH;
  }
  const safeKey = String(lockKey).replace(/[^a-zA-Z0-9._-]/g, '_');
  return path.join(AUTH_DIR, `login-${safeKey}.lock`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isLockHeld(lockPath = LOCK_PATH) {
  return fs.existsSync(lockPath);
}

function isLockStale(lockPath = LOCK_PATH) {
  if (!fs.existsSync(lockPath)) {
    return false;
  }

  try {
    const stats = fs.statSync(lockPath);
    return Date.now() - stats.mtimeMs > STALE_LOCK_MS;
  } catch {
    return true;
  }
}

function releaseLock(lockPath = LOCK_PATH) {
  try {
    if (fs.existsSync(lockPath)) {
      fs.unlinkSync(lockPath);
    }
  } catch {
    // ignore
  }
}

function tryAcquireLock(lockPath = LOCK_PATH) {
  if (isLockStale(lockPath)) {
    releaseLock(lockPath);
  }

  try {
    const fd = fs.openSync(lockPath, 'wx');
    fs.writeFileSync(fd, `${process.pid}:${Date.now()}`);
    fs.closeSync(fd);
    return true;
  } catch {
    return false;
  }
}

async function withLoginLock(task, { timeoutMs = 120000, lockKey = 'global' } = {}) {
  const lockPath = getLockPath(lockKey);
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    if (tryAcquireLock(lockPath)) {
      try {
        return await task();
      } finally {
        releaseLock(lockPath);
      }
    }

    await sleep(300);
  }

  throw new Error(`Timed out after ${timeoutMs}ms waiting for login lock (${lockPath})`);
}

function getLoginLockKeyForUser(username) {
  return hashUsername(username);
}

module.exports = {
  LOCK_PATH,
  getLockPath,
  isLockHeld,
  withLoginLock,
  releaseLock,
  getLoginLockKeyForUser
};
