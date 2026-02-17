/**
 * Template Configuration for New Site
 * Copy this file to create a new site configuration
 * 
 * Usage:
 * 1. Copy this file to: src/sites/{site-name}/config.js
 * 2. Update the configuration values
 */

const SiteConfig = {
  siteName: 'Site Name',
  siteUrl: 'https://example.com',
  
  // DOM Selectors - Update these based on your site's structure
  selectors: {
    // Add your site-specific selectors here
    // Example:
    // mainTable: '.auction-table',
    // lotNumber: '.lot-no'
  },
  
  // Page URLs
  pages: {
    // Add your site-specific page URLs here
    // Example:
    // listPage: 'https://example.com/list',
    // detailPage: 'https://example.com/detail'
  },
  
  // Language Detection (if applicable)
  language: {
    default: 'en',
    // Add language detection logic if needed
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SiteConfig;
}
