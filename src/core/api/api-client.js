/**
 * API Client
 * Centralized API communication with authentication and error handling
 */

class ApiClient {
  constructor(baseURL, authManager = null) {
    this.baseURL = baseURL.replace(/\/$/, ''); // Remove trailing slash
    this.authManager = authManager;
    this.defaultHeaders = {
      'Content-Type': 'application/json'
    };
  }

  /**
   * Set authentication manager
   * @param {AuthManager} authManager - Authentication manager instance
   */
  setAuthManager(authManager) {
    this.authManager = authManager;
  }

  /**
   * Get request headers with authentication
   * @returns {Promise<Object>}
   */
  async getHeaders() {
    const headers = { ...this.defaultHeaders };
    
    // Add authentication token if available
    if (this.authManager) {
      try {
        const token = await this.authManager.getToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      } catch (error) {
        console.warn('Failed to get auth token:', error);
      }
    }
    
    return headers;
  }

  /**
   * Make HTTP request
   * @param {string} method - HTTP method
   * @param {string} endpoint - API endpoint
   * @param {Object} data - Request data
   * @param {Object} options - Additional options
   * @returns {Promise<Object>}
   */
  async request(method, endpoint, data = null, options = {}) {
    const url = endpoint.startsWith('http') ? endpoint : `${this.baseURL}${endpoint}`;
    const headers = await this.getHeaders();
    
    // Merge custom headers
    if (options.headers) {
      Object.assign(headers, options.headers);
    }

    const config = {
      method: method.toUpperCase(),
      headers: headers,
      ...options
    };

    // Add body for POST, PUT, PATCH
    if (data && ['POST', 'PUT', 'PATCH'].includes(config.method)) {
      if (data instanceof FormData) {
        delete config.headers['Content-Type']; // Let browser set it
        config.body = data;
      } else {
        config.body = JSON.stringify(data);
      }
    }

    try {
      const response = await fetch(url, config);
      const responseData = await this.parseResponse(response);
      
      // Handle authentication errors
      if (response.status === 401) {
        if (this.authManager) {
          this.authManager.eventBus.emit('auth:unauthorized');
        }
        throw new Error('Authentication required');
      }

      // Handle other errors
      if (!response.ok) {
        throw new Error(responseData.message || `HTTP ${response.status}: ${response.statusText}`);
      }

      return responseData;
    } catch (error) {
      console.error(`API ${method} ${endpoint} error:`, error);
      
      // Emit error event
      if (this.authManager && this.authManager.eventBus) {
        this.authManager.eventBus.emit('api:error', {
          method,
          endpoint,
          error: error.message
        });
      }
      
      throw error;
    }
  }

  /**
   * Parse response
   * @param {Response} response - Fetch response
   * @returns {Promise<Object>}
   */
  async parseResponse(response) {
    const contentType = response.headers.get('content-type');
    
    if (contentType && contentType.includes('application/json')) {
      return await response.json();
    } else {
      return {
        success: response.ok,
        data: await response.text(),
        status: response.status
      };
    }
  }

  /**
   * GET request
   * @param {string} endpoint - API endpoint
   * @param {Object} params - Query parameters
   * @param {Object} options - Additional options
   * @returns {Promise<Object>}
   */
  async get(endpoint, params = null, options = {}) {
    let url = endpoint;
    
    if (params) {
      const queryString = new URLSearchParams(params).toString();
      url += (url.includes('?') ? '&' : '?') + queryString;
    }
    
    return this.request('GET', url, null, options);
  }

  /**
   * POST request
   * @param {string} endpoint - API endpoint
   * @param {Object} data - Request data
   * @param {Object} options - Additional options
   * @returns {Promise<Object>}
   */
  async post(endpoint, data = null, options = {}) {
    return this.request('POST', endpoint, data, options);
  }

  /**
   * PUT request
   * @param {string} endpoint - API endpoint
   * @param {Object} data - Request data
   * @param {Object} options - Additional options
   * @returns {Promise<Object>}
   */
  async put(endpoint, data = null, options = {}) {
    return this.request('PUT', endpoint, data, options);
  }

  /**
   * PATCH request
   * @param {string} endpoint - API endpoint
   * @param {Object} data - Request data
   * @param {Object} options - Additional options
   * @returns {Promise<Object>}
   */
  async patch(endpoint, data = null, options = {}) {
    return this.request('PATCH', endpoint, data, options);
  }

  /**
   * DELETE request
   * @param {string} endpoint - API endpoint
   * @param {Object} options - Additional options
   * @returns {Promise<Object>}
   */
  async delete(endpoint, options = {}) {
    return this.request('DELETE', endpoint, null, options);
  }
}

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ApiClient;
}
