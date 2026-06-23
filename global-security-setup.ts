const fs = require('fs');
const { PATHS } = require('./config/constants');
const securityConfig = require('./config/security.config');
const ZapClient = require('./utils/security/ZapClient');
const SecurityContext = require('./utils/security/SecurityContext');
const logger = require('./utils/logger');

module.exports = async function globalSecuritySetup() {
  const dirs = [PATHS.SECURITY, PATHS.SECURITY_SCREENSHOTS, PATHS.REPORTS];
  dirs.forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });

  SecurityContext.reset();
  process.env.SECURITY_ZAP_ENABLED = securityConfig.enabled ? 'true' : 'false';

  if (!securityConfig.enabled) {
    logger.warn('Security tests disabled via SECURITY_TESTS_ENABLED=false');
    return;
  }

  const zap = new ZapClient();
  try {
    if (!(await zap.isRunning())) {
      if (securityConfig.zap.autoStart) {
        await zap.start();
      } else {
        logger.warn(
          'ZAP not running — passive proxy scanning disabled. Start ZAP or set ZAP_AUTO_START=true'
        );
        process.env.SECURITY_ZAP_ENABLED = 'false';
        return;
      }
    }
    await zap.newSession(`playwright-security-${Date.now()}`);
    process.env.SECURITY_ZAP_READY = 'true';
    logger.info('OWASP ZAP security session initialized');
  } catch (error) {
    process.env.SECURITY_ZAP_ENABLED = 'false';
    logger.warn(`ZAP setup skipped: ${error.message}`);
  }
};
