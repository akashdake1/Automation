/**
 * Tracks the current worker's parallel slot (0 … workers-1) for per-account auth mapping.
 * Playwright sets TEST_PARALLEL_INDEX in each worker process.
 */
let currentWorkerSlot = 0;

function setWorkerSlot(slot) {
  currentWorkerSlot = Number.isFinite(slot) ? slot : 0;
}

/** @deprecated Use setWorkerSlot */
function setWorkerIndex(index) {
  setWorkerSlot(index);
}

function getWorkerSlot() {
  const fromEnv = parseInt(process.env.TEST_PARALLEL_INDEX, 10);
  if (Number.isFinite(fromEnv)) {
    return fromEnv;
  }
  return currentWorkerSlot;
}

/** @deprecated Use getWorkerSlot */
function getWorkerIndex() {
  return getWorkerSlot();
}

module.exports = {
  setWorkerSlot,
  getWorkerSlot,
  setWorkerIndex,
  getWorkerIndex
};
