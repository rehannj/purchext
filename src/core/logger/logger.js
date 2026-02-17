/**
 * Logger
 * Centralized logging with levels and optional remote logging
 */

class Logger {
  constructor(options = {}) {
    this.level = options.level || 'info';
    this.enableRemoteLogging = options.enableRemoteLogging || false;
    this.remoteEndpoint = options.remoteEndpoint || null;
    this.prefix = options.prefix || '[Extension]';
    
    this.levels = {
      debug: 0,
      info: 1,
      warn: 2,
      error: 3,
      none: 4
    };
  }

  /**
   * Check if level should be logged
   * @param {string} level - Log level
   * @returns {boolean}
   */
  shouldLog(level) {
    return this.levels[level] >= this.levels[this.level];
  }

  /**
   * Format log message
   * @param {string} level - Log level
   * @param {string} message - Log message
   * @param {*} data - Additional data
   * @returns {string}
   */
  formatMessage(level, message, data) {
    const timestamp = new Date().toISOString();
    const prefix = `${this.prefix} [${level.toUpperCase()}] [${timestamp}]`;
    
    if (data !== undefined) {
      return `${prefix} ${message}`, data;
    }
    
    return `${prefix} ${message}`;
  }

  /**
   * Log debug message
   * @param {string} message - Log message
   * @param {*} data - Additional data
   */
  debug(message, data) {
    if (this.shouldLog('debug')) {
      console.debug(this.formatMessage('debug', message), data);
      this.remoteLog('debug', message, data);
    }
  }

  /**
   * Log info message
   * @param {string} message - Log message
   * @param {*} data - Additional data
   */
  info(message, data) {
    if (this.shouldLog('info')) {
      console.info(this.formatMessage('info', message), data);
      this.remoteLog('info', message, data);
    }
  }

  /**
   * Log warning message
   * @param {string} message - Log message
   * @param {*} data - Additional data
   */
  warn(message, data) {
    if (this.shouldLog('warn')) {
      console.warn(this.formatMessage('warn', message), data);
      this.remoteLog('warn', message, data);
    }
  }

  /**
   * Log error message
   * @param {string} message - Log message
   * @param {Error|*} error - Error object or data
   */
  error(message, error) {
    if (this.shouldLog('error')) {
      console.error(this.formatMessage('error', message), error);
      this.remoteLog('error', message, error);
    }
  }

  /**
   * Remote logging (optional)
   * @param {string} level - Log level
   * @param {string} message - Log message
   * @param {*} data - Additional data
   */
  async remoteLog(level, message, data) {
    if (!this.enableRemoteLogging || !this.remoteEndpoint) {
      return;
    }

    try {
      await fetch(this.remoteEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          level,
          message,
          data: data instanceof Error ? {
            message: data.message,
            stack: data.stack
          } : data,
          timestamp: new Date().toISOString(),
          userAgent: navigator.userAgent,
          url: window.location?.href
        })
      });
    } catch (error) {
      // Silently fail remote logging
      console.debug('Remote logging failed:', error);
    }
  }

  /**
   * Set log level
   * @param {string} level - Log level
   */
  setLevel(level) {
    if (this.levels.hasOwnProperty(level)) {
      this.level = level;
    } else {
      this.warn(`Invalid log level: ${level}`);
    }
  }

  /**
   * Enable remote logging
   * @param {string} endpoint - Remote logging endpoint
   */
  enableRemote(endpoint) {
    this.enableRemoteLogging = true;
    this.remoteEndpoint = endpoint;
  }

  /**
   * Disable remote logging
   */
  disableRemote() {
    this.enableRemoteLogging = false;
  }
}

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Logger;
}
