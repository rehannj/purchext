/**
 * TAA CAA Site Configuration
 * Site-specific configuration for taacaa.jp
 */

const TaacaaConfig = {
  siteName: 'TAA CAA',
  siteUrl: 'https://taacaa.jp',
  
  // DOM Selectors
  selectors: {
    table: 'table.favmove',
    tableRow: 'table.favmove tbody tr[align="center"]',
    weekSelector: '#week',
    subnaviShadow: '#subnavi_shadow'
  },
  
  // Page Layout Detection
  layout: {
    withPic: 'withpic',
    withoutPic: 'without_pic'
  },
  
  // Page URLs
  pages: {
    detailJpn: 'https://taacaa.jp/app/preinspection/carDetail.view',
    detailEn: 'https://taacaa.jp/app/en/preinspection/carDetail.view'
  },
  
  // Language Detection
  language: {
    default: 'jpn',
    enPath: '/en/'
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TaacaaConfig;
}
