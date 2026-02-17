/**
 * Content Script Main Entry Point
 * Initializes core services and loads features
 */

(function() {
  'use strict';

  // Initialize core services
  const eventBus = new EventBus();
  const storageManager = new StorageManager();
  const apiClient = new ApiClient('https://purchase.datawise.pk');
  const logger = new Logger({ level: 'info', prefix: '[TC Extension]' });
  
  // Initialize auth manager
  const authManager = new AuthManager(storageManager, apiClient, eventBus);
  apiClient.setAuthManager(authManager);

  // Extension core object
  const ExtensionCore = {
    eventBus,
    storage: storageManager,
    api: apiClient,
    auth: authManager,
    logger,
    features: {},
    config: {
      enabledFeatures: ['bid-display', 'login']
    }
  };

  /**
   * Initialize extension
   */
  async function init() {
    try {
      logger.info('Initializing extension...');
      
      // Initialize authentication
      await authManager.init();
      
      // Load features
      await loadFeatures();
      
      // Set up event listeners
      setupEventListeners();
      
      logger.info('Extension initialized successfully');
      eventBus.emit('extension:initialized');
    } catch (error) {
      logger.error('Extension initialization failed', error);
    }
  }

  /**
   * Load enabled features
   */
  async function loadFeatures() {
    const featuresToLoad = ExtensionCore.config.enabledFeatures;
    
    for (const featureName of featuresToLoad) {
      try {
        await loadFeature(featureName);
      } catch (error) {
        logger.error(`Failed to load feature: ${featureName}`, error);
      }
    }
  }

  /**
   * Load a feature module
   * @param {string} featureName - Feature name
   */
  async function loadFeature(featureName) {
    // Feature loading logic
    // In a build system, this would dynamically import modules
    // For now, we'll use feature registry
    
    switch (featureName) {
      case 'bid-display':
        if (typeof initTaacaaBidExtension === 'function') {
          // Initialize existing bid display feature
          // Pass core services as dependencies
          initTaacaaBidExtension(ExtensionCore);
          ExtensionCore.features['bid-display'] = true;
        }
        break;
      case 'login':
        // Login UI is handled in the feature itself
        ExtensionCore.features['login'] = true;
        break;
      default:
        logger.warn(`Unknown feature: ${featureName}`);
    }
  }

  /**
   * Set up global event listeners
   */
  function setupEventListeners() {
    // Handle authentication events
    eventBus.on('auth:login-success', (data) => {
      logger.info('User logged in', data);
    });

    eventBus.on('auth:logout-success', () => {
      logger.info('User logged out');
    });

    eventBus.on('auth:unauthorized', () => {
      logger.warn('Unauthorized access detected');
      // Could show login prompt or redirect
    });

    // Handle API errors
    eventBus.on('api:error', (data) => {
      logger.error('API error', data);
    });
  }

  // Make ExtensionCore available globally for features
  window.ExtensionCore = ExtensionCore;

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
