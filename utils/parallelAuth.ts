const {
  isSingleSessionMode,
  getPoolSize,
  getShardId,
  getCredentialsForParallelIndex
} = require('./credentialPool');

function resolveWorkerCount(requestedWorkers) {
  if (isSingleSessionMode()) {
    return 1;
  }

  const poolSize = getPoolSize();
  const workers = Number.isFinite(requestedWorkers) ? requestedWorkers : 1;
  return Math.max(1, Math.min(workers, poolSize));
}

function resolveFullyParallel(requestedFullyParallel) {
  if (isSingleSessionMode()) {
    return false;
  }
  return requestedFullyParallel !== false;
}

function getAuthContext(parallelIndex = 0) {
  return {
    singleSession: isSingleSessionMode(),
    parallelIndex,
    shardId: getShardId(parallelIndex),
    credentials: getCredentialsForParallelIndex(parallelIndex)
  };
}

module.exports = {
  isSingleSessionMode,
  resolveWorkerCount,
  resolveFullyParallel,
  getAuthContext,
  getShardId,
  getCredentialsForParallelIndex,
  getPoolSize
};
