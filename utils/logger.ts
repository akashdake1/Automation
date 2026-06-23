const winston = require('winston');
const fs = require('fs');
const path = require('path');

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Define common format for file logging
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, stack }) => {
    return stack ? 
      `${timestamp} [${level.toUpperCase()}]: ${message}\n${stack}` :
      `${timestamp} [${level.toUpperCase()}]: ${message}`;
  })
);

// Define format for console output
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, stack }) => {
    return stack ? 
      `${timestamp} ${level}: ${message}\n${stack}` :
      `${timestamp} ${level}: ${message}`;
  })
);

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  transports: [
    // Console output
    new winston.transports.Console({
      format: consoleFormat,
      handleExceptions: true,
    }),
    // File output - execution log (all levels)
    new winston.transports.File({ 
      filename: path.join(logsDir, 'execution.log'),
      format: fileFormat,
      maxsize: 5242880, // 5MB
      maxFiles: 5,
      handleExceptions: true,
    }),
    // Error file - error log only
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      format: fileFormat,
      maxsize: 5242880, // 5MB
      maxFiles: 5,
      handleExceptions: true,
    })
  ],
  exceptionHandlers: [
    new winston.transports.File({ 
      filename: path.join(logsDir, 'exceptions.log'),
      format: fileFormat,
    })
  ],
  exitOnError: false
});

// Handle uncaught exceptions
logger.on('error', (error) => {
  console.error('Logger error:', error);
});

// Ensure logs are flushed before process exits
process.on('exit', () => {
  logger.transports.forEach(transport => {
    if (transport.close) {
      transport.close();
    }
  });
});

module.exports = logger;
