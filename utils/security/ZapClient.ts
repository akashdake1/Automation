// @ts-nocheck
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const securityConfig = require('../../config/security.config');
const logger = require('../logger');

class ZapClient {
  constructor(options: any = {}) {
    this.apiUrl = (options.apiUrl || securityConfig.zap.apiUrl).replace(/\/$/, '');
    this.apiKey = options.apiKey ?? securityConfig.zap.apiKey;
    this.proxy = options.proxy || securityConfig.zap.proxy;
    this.autoStarted = false;
    this.dockerContainer = options.dockerContainer || 'playwright-zap';
    this.process = null;
  }

  apiUrlWithKey(endpoint) {
    const separator = endpoint.includes('?') ? '&' : '?';
    const keyPart = this.apiKey ? `${separator}apikey=${encodeURIComponent(this.apiKey)}` : '';
    return `${this.apiUrl}${endpoint}${keyPart}`;
  }

  async request(endpoint, { timeoutMs = 30000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(this.apiUrlWithKey(endpoint), {
        signal: controller.signal
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(`ZAP API ${response.status}: ${text.slice(0, 200)}`);
      }
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async isRunning() {
    try {
      const result = await this.request('/JSON/core/view/version/', { timeoutMs: 5000 });
      return Boolean(result?.version);
    } catch {
      return false;
    }
  }

  async waitUntilReady(maxWaitMs = 120000) {
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      if (await this.isRunning()) {
        logger.info(`ZAP ready: ${(await this.getVersion()) || 'unknown version'}`);
        return true;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    return false;
  }

  async getVersion() {
    const result = await this.request('/JSON/core/view/version/');
    return result?.version;
  }

  async start() {
    if (await this.isRunning()) {
      logger.info('ZAP already running — reusing instance');
      return;
    }

    if (securityConfig.zap.autoStart) {
      await this.startViaDocker().catch(async () => {
        await this.startViaLocalBinary();
      });
    } else {
      throw new Error(
        'ZAP is not running. Start ZAP manually, set ZAP_AUTO_START=true, or use Docker.'
      );
    }

    const ready = await this.waitUntilReady();
    if (!ready) {
      throw new Error('ZAP failed to become ready within timeout');
    }
    this.autoStarted = true;
  }

  async startViaDocker() {
    try {
      execSync(`docker rm -f ${this.dockerContainer}`, { stdio: 'ignore' });
    } catch {
      /* container may not exist */
    }

    logger.info(`Starting ZAP via Docker (${securityConfig.zap.dockerImage})`);
    this.process = spawn(
      'docker',
      [
        'run',
        '-d',
        '--name',
        this.dockerContainer,
        '-p',
        '8080:8080',
        '-p',
        '8090:8090',
        securityConfig.zap.dockerImage,
        'zap.sh',
        '-daemon',
        '-host',
        '0.0.0.0',
        '-port',
        '8080',
        '-config',
        'api.addrs.addr.name=.*',
        '-config',
        'api.addrs.addr.regex=true',
        '-config',
        'api.disablekey=true'
      ],
      { stdio: 'ignore', detached: true }
    );
    this.process.unref();
  }

  async startViaLocalBinary() {
    const zapPath = securityConfig.zap.zapPath;
    if (!zapPath || !fs.existsSync(zapPath)) {
      throw new Error('ZAP_PATH not configured for local start');
    }
    logger.info(`Starting ZAP locally: ${zapPath}`);
    this.process = spawn(
      zapPath,
      [
        '-daemon',
        '-port',
        '8080',
        '-config',
        'api.disablekey=true',
        '-config',
        'api.addrs.addr.name=.*',
        '-config',
        'api.addrs.addr.regex=true'
      ],
      { stdio: 'ignore', detached: true }
    );
    this.process.unref();
  }

  async stop() {
    if (!this.autoStarted) {
      return;
    }

    try {
      await this.request('/JSON/core/action/shutdown/');
      logger.info('ZAP shutdown requested');
    } catch {
      try {
        execSync(`docker rm -f ${this.dockerContainer}`, { stdio: 'ignore' });
        logger.info('ZAP Docker container removed');
      } catch {
        logger.warn('Could not stop ZAP cleanly');
      }
    }
    this.autoStarted = false;
  }

  async newSession(name = 'playwright-security') {
    await this.request(
      `/JSON/core/action/newSession/?name=${encodeURIComponent(name)}&overwrite=true`
    );
  }

  async accessUrl(url) {
    await this.request(`/JSON/core/action/accessUrl/?url=${encodeURIComponent(url)}`);
  }

  async spider(url) {
    const result = await this.request(
      `/JSON/spider/action/scan/?url=${encodeURIComponent(url)}`
    );
    const scanId = result.scan;
    await this.waitForScan('/JSON/spider/view/status/', scanId, securityConfig.zap.spiderMaxDurationMs);
    return scanId;
  }

  async activeScan(url) {
    const result = await this.request(
      `/JSON/ascan/action/scan/?url=${encodeURIComponent(url)}&recurse=true`
    );
    const scanId = result.scan;
    await this.waitForScan('/JSON/ascan/view/status/', scanId, securityConfig.zap.activeScanMaxDurationMs);
    return scanId;
  }

  async waitForScan(statusEndpoint, scanId, maxMs) {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      const status = await this.request(`${statusEndpoint}?scanId=${scanId}`);
      const progress = parseInt(status.status, 10);
      if (progress >= 100) {
        return;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    logger.warn(`ZAP scan ${scanId} timed out after ${maxMs}ms`);
  }

  async getAlerts(baseurl = '') {
    const endpoint = baseurl
      ? `/JSON/core/view/alerts/?baseurl=${encodeURIComponent(baseurl)}&start=0&count=500`
      : '/JSON/core/view/alerts/?start=0&count=500';
    const result = await this.request(endpoint);
    return result.alerts || [];
  }

  async getAlertsSummary() {
    const result = await this.request('/JSON/core/view/alertsSummary/');
    return result.alertsSummary || {};
  }

  normalizeRisk(risk) {
    const map = { '0': 'Informational', '1': 'Low', '2': 'Medium', '3': 'High', '4': 'Critical' };
    if (typeof risk === 'string' && map[risk]) {
      return map[risk];
    }
    return String(risk || 'Informational');
  }

  filterAlertsByRisk(alerts, risks = securityConfig.zap.failOnRisk) {
    const riskSet = new Set(risks.map((r) => r.toLowerCase()));
    return alerts.filter((alert) => {
      const riskName = (alert.riskdesc || this.normalizeRisk(alert.risk) || '').split(' ')[0];
      return riskSet.has(riskName.toLowerCase());
    });
  }

  groupAlertsByRisk(alerts) {
    const groups = {
      Critical: [],
      High: [],
      Medium: [],
      Low: [],
      Informational: []
    };
    for (const alert of alerts) {
      const risk = (alert.riskdesc || this.normalizeRisk(alert.risk) || 'Informational').split(
        ' '
      )[0];
      const key = groups[risk] ? risk : 'Informational';
      groups[key].push(alert);
    }
    return groups;
  }

  async saveReports(outputDir) {
    fs.mkdirSync(outputDir, { recursive: true });
    const paths = {
      html: path.join(outputDir, securityConfig.reports.zapHtml),
      xml: path.join(outputDir, securityConfig.reports.zapXml),
      json: path.join(outputDir, securityConfig.reports.zapJson)
    };

    const [html, xml, alerts] = await Promise.all([
      fetch(this.apiUrlWithKey('/OTHER/core/other/htmlreport/')).then((r) => r.text()),
      fetch(this.apiUrlWithKey('/OTHER/core/other/xmlreport/')).then((r) => r.text()),
      this.getAlerts()
    ]);

    fs.writeFileSync(paths.html, html, 'utf8');
    fs.writeFileSync(paths.xml, xml, 'utf8');
    fs.writeFileSync(paths.json, JSON.stringify(alerts, null, 2), 'utf8');
    logger.info(`ZAP reports saved to ${outputDir}`);
    return paths;
  }

  assertNoCriticalFindings(alerts) {
    const failing = this.filterAlertsByRisk(alerts);
    if (failing.length > 0) {
      const summary = failing
        .slice(0, 10)
        .map((a) => `[${a.riskdesc || a.risk}] ${a.alert} — ${a.url}`)
        .join('\n');
      throw new Error(
        `ZAP found ${failing.length} alert(s) at configured risk levels:\n${summary}`
      );
    }
  }
}

module.exports = ZapClient;
