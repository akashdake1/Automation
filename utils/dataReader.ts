const fs = require('fs');
const path = require('path');
const logger = require('./logger');

class DataReader {
  /**
   * Read JSON test data file
   * @param {string} filePath - Path to JSON file
   * @returns {object} Parsed JSON data
   */
  static resolvePath(filePath) {
    if (path.isAbsolute(filePath)) {
      return filePath;
    }
    return path.resolve(process.cwd(), filePath);
  }

  static getTestData(filePath) {
    try {
      const fullPath = this.resolvePath(filePath);
      const fileContent = fs.readFileSync(fullPath, 'utf8');
      const data = JSON.parse(fileContent);
      logger.info(`Test data loaded from: ${filePath}`);
      return data;
    } catch (error) {
      logger.error(`Failed to read test data from ${filePath}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Read specific test data by key
   * @param {string} filePath - Path to JSON file
   * @param {string} key - Data key
   * @returns {object} Specific test data
   */
  static getTestDataByKey(filePath, key) {
    try {
      const data = this.getTestData(filePath);
      if (!data[key]) {
        throw new Error(`Key '${key}' not found in test data`);
      }
      logger.info(`Retrieved test data for key: ${key}`);
      return data[key];
    } catch (error) {
      logger.error(`Failed to retrieve test data by key '${key}': ${error.message}`);
      throw error;
    }
  }

}

module.exports = DataReader;
