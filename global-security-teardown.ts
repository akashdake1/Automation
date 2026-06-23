const securityConfig = require('./config/security.config');
const ZapClient = require('./utils/security/ZapClient');
const SecurityContext = require('./utils/security/SecurityContext');
const SecurityReportBuilder = require('./utils/security/SecurityReportBuilder');
const logger = require('./utils/logger');

module.exports = async function globalSecurityTeardown() {
  if (!securityConfig.enabled) {
    return;
  }

  const zap = new ZapClient();
  const reportBuilder = new SecurityReportBuilder(securityConfig.reports.dir);
  const state = SecurityContext.load();

  reportBuilder.findings = state.findings;
  reportBuilder.playwrightResults = state.playwrightResults;

  let zapReportPaths = {};
  let alerts = [];

  if (process.env.SECURITY_ZAP_ENABLED === 'true' && (await zap.isRunning())) {
    try {
      if (securityConfig.zap.runActiveScanAfterAuth) {
        await zap.activeScan(securityConfig.baseURL).catch((e) =>
          logger.warn(`ZAP active scan: ${e.message}`)
        );
      }
      alerts = await zap.getAlerts(securityConfig.baseURL);
      SecurityContext.setZapAlerts(alerts);
      reportBuilder.setZapAlerts(alerts);
      zapReportPaths = await zap.saveReports(securityConfig.reports.dir);
    } catch (error) {
      logger.error(`ZAP report generation failed: ${error.message}`);
    }

    if (securityConfig.zap.autoStop) {
      await zap.stop().catch(() => {});
    }
  }

  const paths = reportBuilder.writeReports(zapReportPaths);
  logger.info(`Security dashboard: ${paths.dashboardPath}`);
  logger.info(`Consolidated report: ${paths.consolidatedPath}`);

  if (process.env.ENABLE_EMAIL_REPORT !== 'false') {
    try {
      const { runPostExecution } = require('./scripts/postExecution');
      await runPostExecution();
    } catch (error) {
      logger.error(`Security run email step failed: ${error.message}`);
    }
  }

  const failingAlerts = zap.filterAlertsByRisk(alerts);
  if (failingAlerts.length > 0) {
    const message = `Security gate failed — ${failingAlerts.length} ZAP alert(s) at ${securityConfig.zap.failOnRisk.join(', ')}`;
    logger.error(message);
    if (process.env.CI === 'true' || process.env.SECURITY_FAIL_ON_ZAP === 'true') {
      throw new Error(message);
    }
  }
};
