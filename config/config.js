/**
 * Extension Configuration
 * Centralized configuration management
 */

const ExtensionConfig = {
  // API Configuration
  api: {
    baseURL: 'https://purchase.datawise.pk',
    timeout: 15000,
    retryAttempts: 3,
    retryDelay: 1000
  },

  // Authentication Configuration
  auth: {
    loginEndpoint: '/api/login',
    refreshEndpoint: '/api/refresh',
    tokenStorageKey: 'auth_token',
    userStorageKey: 'auth_user',
    tokenExpiryKey: 'auth_token_expires',
    refreshThreshold: 5 * 60 * 1000, // 5 minutes before expiry
    enableAutoRefresh: true
  },

  // Feature Configuration
  features: {
    'bid-display': {
      enabled: true,
      requiresAuth: false,
      endpoints: {
        showBid: '/api/purchase-data'
      }
    },
    'login': {
      enabled: true,
      requiresAuth: false
    }
    // Add more features here
  },

  // UI Configuration
  ui: {
    loginPanel: {
      position: 'top',
      width: '180px',
      backgroundColor: '#FFEA00'
    },
    modal: {
      zIndex: 10001,
      animationDuration: 300
    }
  },

  // Storage Configuration
  storage: {
    enableEncryption: true,
    encryptionKeys: ['auth_token', 'password', 'api_key']
  },

  // Logging Configuration
  logging: {
    level: 'info', // 'debug', 'info', 'warn', 'error', 'none'
    enableRemoteLogging: false,
    remoteEndpoint: null
  },

  // Content Script Configuration
  contentScripts: {
    matches: [
      'https://taacaa.jp/*'
    ],
    runAt: 'document_idle'
  },

  // Site-specific Configuration
  sites: {
    'taacaa.jp': {
      language: {
        default: 'jpn',
        enPath: '/en/',
        detectFromURL: true
      },
      features: {
        'bid-display': true,
        'login': true
      }
    }
  }
};

// Export for use in modules
if (typeof window !== 'undefined') {
  window.ExtensionConfig = ExtensionConfig;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ExtensionConfig;
}
