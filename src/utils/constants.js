/**
 * Constants
 * Shared constants across the extension
 */

const Constants = {
  // Extension Info
  EXTENSION_NAME: 'TC Web Extension',
  EXTENSION_VERSION: '2.0.0',

  // Storage Keys
  STORAGE_KEYS: {
    AUTH_TOKEN: 'auth_token',
    AUTH_USER: 'auth_user',
    AUTH_TOKEN_EXPIRES: 'auth_token_expires',
    USER_PREFERENCES: 'user_preferences',
    FEATURE_SETTINGS: 'feature_settings'
  },

  // Event Names
  EVENTS: {
    // Authentication Events
    AUTH_INITIALIZED: 'auth:initialized',
    AUTH_LOGIN_SUCCESS: 'auth:login-success',
    AUTH_LOGIN_ERROR: 'auth:login-error',
    AUTH_LOGOUT_SUCCESS: 'auth:logout-success',
    AUTH_TOKEN_CHANGED: 'auth:token-changed',
    AUTH_TOKEN_REFRESHED: 'auth:token-refreshed',
    AUTH_TOKEN_REFRESH_FAILED: 'auth:token-refresh-failed',
    AUTH_UNAUTHORIZED: 'auth:unauthorized',
    
    // Extension Events
    EXTENSION_INITIALIZED: 'extension:initialized',
    EXTENSION_ERROR: 'extension:error',
    
    // API Events
    API_ERROR: 'api:error',
    API_SUCCESS: 'api:success',
    
    // Feature Events
    FEATURE_LOADED: 'feature:loaded',
    FEATURE_ERROR: 'feature:error'
  },

  // API Endpoints
  ENDPOINTS: {
    LOGIN: '/api/login',
    REFRESH: '/api/refresh',
    SHOW_BID: '/api/purchase-data'
  },

  // UI Constants
  UI: {
    MODAL_Z_INDEX: 10001,
    PANEL_Z_INDEX: 10000,
    ANIMATION_DURATION: 300
  },

  // Time Constants
  TIME: {
    SECOND: 1000,
    MINUTE: 60 * 1000,
    HOUR: 60 * 60 * 1000,
    DAY: 24 * 60 * 60 * 1000
  }
};

// Export for use in modules
if (typeof window !== 'undefined') {
  window.Constants = Constants;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Constants;
}
