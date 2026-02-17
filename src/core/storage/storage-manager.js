/**
 * Storage Manager
 * Centralized storage management with encryption support
 */

class StorageManager {
  constructor() {
    this.storage = chrome.storage.local;
    this.encryptionEnabled = false;
  }

  /**
   * Get value from storage
   * @param {string} key - Storage key
   * @param {*} defaultValue - Default value if key doesn't exist
   * @returns {Promise<*>}
   */
  async get(key, defaultValue = null) {
    try {
      const result = await this.storage.get(key);
      const value = result[key];
      
      if (value === undefined) {
        return defaultValue;
      }
      
      // Decrypt if needed
      if (this.encryptionEnabled && typeof value === 'string' && value.startsWith('encrypted:')) {
        return this.decrypt(value.substring(10));
      }
      
      return value;
    } catch (error) {
      console.error(`Storage get error for key "${key}":`, error);
      return defaultValue;
    }
  }

  /**
   * Set value in storage
   * @param {string} key - Storage key
   * @param {*} value - Value to store
   * @param {boolean} encrypt - Whether to encrypt the value
   * @returns {Promise<void>}
   */
  async set(key, value, encrypt = false) {
    try {
      let valueToStore = value;
      
      // Encrypt if requested
      if (encrypt || (this.encryptionEnabled && this.shouldEncrypt(key))) {
        valueToStore = 'encrypted:' + this.encrypt(JSON.stringify(value));
      }
      
      await this.storage.set({ [key]: valueToStore });
    } catch (error) {
      console.error(`Storage set error for key "${key}":`, error);
      throw error;
    }
  }

  /**
   * Remove value from storage
   * @param {string|string[]} keys - Key(s) to remove
   * @returns {Promise<void>}
   */
  async remove(keys) {
    try {
      const keysArray = Array.isArray(keys) ? keys : [keys];
      await this.storage.remove(keysArray);
    } catch (error) {
      console.error(`Storage remove error for keys "${keys}":`, error);
      throw error;
    }
  }

  /**
   * Clear all storage
   * @returns {Promise<void>}
   */
  async clear() {
    try {
      await this.storage.clear();
    } catch (error) {
      console.error('Storage clear error:', error);
      throw error;
    }
  }

  /**
   * Get all keys
   * @returns {Promise<Object>}
   */
  async getAll() {
    try {
      return await this.storage.get(null);
    } catch (error) {
      console.error('Storage getAll error:', error);
      return {};
    }
  }

  /**
   * Check if key exists
   * @param {string} key - Storage key
   * @returns {Promise<boolean>}
   */
  async has(key) {
    try {
      const result = await this.storage.get(key);
      return result[key] !== undefined;
    } catch (error) {
      console.error(`Storage has error for key "${key}":`, error);
      return false;
    }
  }

  /**
   * Determine if a key should be encrypted
   * @param {string} key - Storage key
   * @returns {boolean}
   */
  shouldEncrypt(key) {
    const sensitiveKeys = ['auth_token', 'password', 'api_key', 'secret'];
    return sensitiveKeys.some(sensitive => key.toLowerCase().includes(sensitive));
  }

  /**
   * Simple encryption (for sensitive data)
   * In production, use a proper encryption library
   * @param {string} data - Data to encrypt
   * @returns {string}
   */
  encrypt(data) {
    // Simple base64 encoding (replace with proper encryption in production)
    // For production, use: crypto.subtle.encrypt or a library like crypto-js
    try {
      return btoa(unescape(encodeURIComponent(data)));
    } catch (error) {
      console.error('Encryption error:', error);
      return data;
    }
  }

  /**
   * Simple decryption
   * @param {string} encryptedData - Encrypted data
   * @returns {*}
   */
  decrypt(encryptedData) {
    try {
      const decrypted = decodeURIComponent(escape(atob(encryptedData)));
      return JSON.parse(decrypted);
    } catch (error) {
      console.error('Decryption error:', error);
      return encryptedData;
    }
  }

  /**
   * Enable encryption for sensitive keys
   */
  enableEncryption() {
    this.encryptionEnabled = true;
  }

  /**
   * Disable encryption
   */
  disableEncryption() {
    this.encryptionEnabled = false;
  }
}

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StorageManager;
}
