const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const archiver = require('archiver');
const { PATHS } = require('../config/constants');
const logger = require('./logger');

const RESULT_DIRS = [
  PATHS.ALLURE_RESULTS,
  path.join(process.cwd(), 'allure-results')
];

const REPORT_DIR = PATHS.ALLURE_REPORT;
const REPORT_ZIP = path.join(PATHS.REPORTS, 'allure-report.zip');

class AllureHelper {
  static findResultsDir() {
    for (const dir of RESULT_DIRS) {
      if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
        return dir;
      }
    }
    return null;
  }

  /**
   * Zip Allure report directory
   * @param {string} reportDir - Allure report directory path
   * @param {string} outputPath - Output zip file path
   * @returns {Promise<void>}
   */
  static zipAllureReport(reportDir = REPORT_DIR, outputPath = REPORT_ZIP) {
    return new Promise((resolve, reject) => {
      try {
        // Ensure report directory exists
        if (!fs.existsSync(reportDir)) {
          logger.warn(`Report directory not found: ${reportDir}`);
          resolve(undefined);
          return;
        }

        // Create output directory if needed
        const outputDir = path.dirname(outputPath);
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }

        const output = fs.createWriteStream(outputPath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        output.on('close', () => {
          logger.info(`Allure report zipped successfully. Size: ${archive.pointer()} bytes`);
          resolve(undefined);
        });

        archive.on('error', (err) => {
          logger.error(`Error creating zip archive: ${err.message}`);
          reject(err);
        });

        archive.pipe(output);
        archive.directory(reportDir, false);
        archive.finalize();
      } catch (error) {
        logger.error(`Failed to zip Allure report: ${error.message}`);
        reject(error);
      }
    });
  }

  /**
   * Generate Allure HTML report from results
   * @param {string} resultsDir - Allure results directory
   * @param {string} outputDir - Allure report output directory
   * @returns {Promise<boolean>} True if report generated
   */
  static generateAllureReport(resultsDir, outputDir = REPORT_DIR) {
    return new Promise((resolve, reject) => {
      try {
        const resolvedResultsDir = resultsDir || this.findResultsDir();
        if (!resolvedResultsDir) {
          logger.warn('No Allure results found');
          resolve(false);
          return;
        }

        const command = `npx allure generate "${resolvedResultsDir}" --clean -o "${outputDir}"`;

        exec(command, { cwd: path.resolve('.') }, (error, stdout, stderr) => {
          if (error) {
            logger.error(`Failed to generate Allure report: ${stderr || error.message}`);
            reject(error);
            return;
          }

          logger.info(`Allure report generated successfully at: ${outputDir}`);
          resolve(true);
        });
      } catch (error) {
        logger.error(`Failed to generate Allure report: ${error.message}`);
        reject(error);
      }
    });
  }

  /**
   * Check if Allure results exist
   * @param {string} resultsDir - Allure results directory
   * @returns {boolean} True if results exist
   */
  static hasAllureResults() {
    return Boolean(this.findResultsDir());
  }
  /**
   * Get Allure results summary
   * @param {string} resultsDir - Allure results directory
   * @returns {object} Summary statistics
   */
  static getAllureResultsSummary(resultsDir = './reports/allure-results') {
    try {
      if (!fs.existsSync(resultsDir)) {
        logger.warn(`Results directory not found: ${resultsDir}`);
        return null;
      }

      const files = fs.readdirSync(resultsDir);
      const testResultFiles = files.filter(f => f.endsWith('-result.json'));
      
      logger.info(`Found ${testResultFiles.length} test result files`);
      return {
        totalResults: testResultFiles.length,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      logger.error(`Failed to get Allure summary: ${error.message}`);
      return null;
    }
  }

  /**
   * Clean Allure results
   * @param {string} resultsDir - Allure results directory
   */
  static cleanAllureResults(resultsDir = './reports/allure-results') {
    try {
      if (fs.existsSync(resultsDir)) {
        fs.rmSync(resultsDir, { recursive: true, force: true });
        logger.info('Allure results directory cleaned');
      }
    } catch (error) {
      logger.error(`Failed to clean Allure results: ${error.message}`);
    }
  }
}

module.exports = AllureHelper;
