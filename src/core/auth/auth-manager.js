/**
 * Authentication Manager
 * Handles user authentication, token management, and session handling
 */

class AuthManager {
  constructor(storageManager, apiClient, eventBus) {
    this.storage = storageManager;
    this.api = apiClient;
    this.eventBus = eventBus;
    this.currentUser = null;
    this.tokenRefreshTimer = null;
    
    // Bind methods
    this.init = this.init.bind(this);
    this.login = this.login.bind(this);
    this.logout = this.logout.bind(this);
    this.isAuthenticated = this.isAuthenticated.bind(this);
    this.getToken = this.getToken.bind(this);
    this.refreshToken = this.refreshToken.bind(this);
    
    // Listen for storage changes (multi-tab sync)
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes.auth_token) {
        this.eventBus.emit('auth:token-changed', {
          hasToken: !!changes.auth_token.newValue
        });
      }
    });
  }

  /**
   * Initialize authentication manager
   */
  async init() {
    try {
      const token = await this.storage.get('auth_token');
      const user = await this.storage.get('auth_user');
      
      if (token && user) {
        this.currentUser = user;
        // Validate token and set up refresh
        await this.validateAndRefreshToken();
      }
      
      this.eventBus.emit('auth:initialized', {
        isAuthenticated: this.isAuthenticated()
      });
    } catch (error) {
      console.error('Auth initialization error:', error);
      this.eventBus.emit('auth:error', { error });
    }
  }

  /**
   * Login user
   * @param {string} username - User username
   * @param {string} password - User password
   * @returns {Promise<Object>} Login result
   */
  async login(username, password) {
    if (!username || !password) {
      throw new Error('Username and password are required');
    }

    try {
      const response = await this.api.post('/api/login', {
        username: username.trim(),
        password: password
      });

      if (response.success && response.data) {
        const { token, access_token, user, expires_in } = response.data;
        const authToken = token || access_token;
        
        if (!authToken) {
          throw new Error('No token received from server');
        }

        // Store token and user info
        await this.storage.set('auth_token', authToken);
        await this.storage.set('auth_user', user || { username });
        
        if (expires_in) {
          const expirationTime = Date.now() + (expires_in * 1000);
          await this.storage.set('auth_token_expires', expirationTime);
        }

        this.currentUser = user || { username };
        
        // Set up token refresh
        this.scheduleTokenRefresh(expires_in);
        
        // Emit success event
        this.eventBus.emit('auth:login-success', {
          user: this.currentUser
        });

        return {
          success: true,
          user: this.currentUser
        };
      } else {
        throw new Error(response.message || 'Login failed');
      }
    } catch (error) {
      console.error('Login error:', error);
      this.eventBus.emit('auth:login-error', { error: error.message });
      throw error;
    }
  }

  /**
   * Logout user
   */
  async logout() {
    try {
      // Clear token refresh timer
      if (this.tokenRefreshTimer) {
        clearTimeout(this.tokenRefreshTimer);
        this.tokenRefreshTimer = null;
      }

      // Clear stored data
      await this.storage.remove('auth_token');
      await this.storage.remove('auth_user');
      await this.storage.remove('auth_token_expires');
      
      this.currentUser = null;
      
      // Emit logout event
      this.eventBus.emit('auth:logout-success');
      
      return { success: true };
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  }

  /**
   * Check if user is authenticated
   * @returns {boolean}
   */
  async isAuthenticated() {
    const token = await this.getToken();
    return !!token;
  }

  /**
   * Get current authentication token
   * @returns {Promise<string|null>}
   */
  async getToken() {
    try {
      const token = await this.storage.get('auth_token');
      const expiresAt = await this.storage.get('auth_token_expires');
      
      // Check if token is expired
      if (expiresAt && Date.now() >= expiresAt) {
        // Try to refresh
        await this.refreshToken();
        return await this.storage.get('auth_token');
      }
      
      return token;
    } catch (error) {
      console.error('Get token error:', error);
      return null;
    }
  }

  /**
   * Get current user
   * @returns {Object|null}
   */
  async getCurrentUser() {
    if (this.currentUser) {
      return this.currentUser;
    }
    
    const user = await this.storage.get('auth_user');
    this.currentUser = user;
    return user;
  }

  /**
   * Validate and refresh token if needed
   */
  async validateAndRefreshToken() {
    const expiresAt = await this.storage.get('auth_token_expires');
    
    if (expiresAt) {
      const timeUntilExpiry = expiresAt - Date.now();
      const refreshThreshold = 5 * 60 * 1000; // 5 minutes
      
      if (timeUntilExpiry < refreshThreshold) {
        await this.refreshToken();
      } else {
        this.scheduleTokenRefresh((timeUntilExpiry / 1000) - 300); // Refresh 5 min before expiry
      }
    }
  }

  /**
   * Refresh authentication token
   */
  async refreshToken() {
    try {
      const currentToken = await this.storage.get('auth_token');
      if (!currentToken) {
        throw new Error('No token to refresh');
      }

      const response = await this.api.post('/api/refresh', {
        token: currentToken
      });

      if (response.success && response.data) {
        const { token, access_token, expires_in } = response.data;
        const authToken = token || access_token;
        
        await this.storage.set('auth_token', authToken);
        
        if (expires_in) {
          const expirationTime = Date.now() + (expires_in * 1000);
          await this.storage.set('auth_token_expires', expirationTime);
          this.scheduleTokenRefresh(expires_in);
        }
        
        this.eventBus.emit('auth:token-refreshed');
        return authToken;
      } else {
        throw new Error('Token refresh failed');
      }
    } catch (error) {
      console.error('Token refresh error:', error);
      // If refresh fails, logout user
      await this.logout();
      this.eventBus.emit('auth:token-refresh-failed', { error });
      throw error;
    }
  }

  /**
   * Schedule token refresh
   * @param {number} expiresIn - Seconds until expiration
   */
  scheduleTokenRefresh(expiresIn) {
    if (this.tokenRefreshTimer) {
      clearTimeout(this.tokenRefreshTimer);
    }

    if (expiresIn) {
      // Refresh 5 minutes before expiration
      const refreshTime = Math.max((expiresIn - 300) * 1000, 60000); // At least 1 minute
      
      this.tokenRefreshTimer = setTimeout(() => {
        this.refreshToken().catch(console.error);
      }, refreshTime);
    }
  }

  /**
   * Require authentication - throws if not authenticated
   * @throws {Error} If not authenticated
   */
  async requireAuth() {
    const isAuth = await this.isAuthenticated();
    if (!isAuth) {
      throw new Error('Authentication required');
    }
  }
}

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AuthManager;
}
