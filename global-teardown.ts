const { runPostExecution } = require('./scripts/postExecution');

/**
 * Runs after every Playwright execution: generates HTML reports and emails recipients.
 */
module.exports = async function globalTeardown() {
  await runPostExecution();
};
