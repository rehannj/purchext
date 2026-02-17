# Extension Structure Guide

یہ document extension کی folder structure اور organization explain کرتا ہے۔

## Folder Structure

```
purchext/
├── src/
│   ├── core/                    # Core services (shared across all sites)
│   │   ├── api/
│   │   │   └── api-client.js    # API communication
│   │   ├── auth/
│   │   │   └── auth-manager.js  # Authentication management
│   │   ├── events/
│   │   │   └── event-bus.js     # Event system
│   │   ├── logger/
│   │   │   └── logger.js        # Logging utility
│   │   └── storage/
│   │       └── storage-manager.js # Storage management
│   ├── sites/                   # Site-specific extensions
│   │   ├── _template/           # Template for new sites
│   │   │   ├── content.js       # Template content script
│   │   │   └── config.js        # Template config
│   │   ├── taacaa/              # TAA CAA site extension
│   │   │   ├── content.js       # TAA CAA specific logic
│   │   │   └── config.js         # TAA CAA configuration
│   │   └── README.md            # Sites folder documentation
│   ├── utils/
│   │   └── constants.js         # Shared constants
│   └── content/
│       └── content-main.js      # Main content script loader (optional)
├── config/
│   └── config.js                # Global configuration
├── manifest.json                # Extension manifest
├── background.js                # Background service worker
├── popup.html                   # Extension popup UI
├── popup.js                     # Extension popup logic
├── content.js                   # Legacy content script (can be removed)
├── design.css                   # Styles
├── jquery.js                    # jQuery library
├── jquery_ui.js                 # jQuery UI library
└── STRUCTURE.md                 # This file
```

## Key Concepts

### 1. Core Services (`src/core/`)
یہ shared services ہیں جو تمام sites استعمال کر سکتی ہیں:
- **API Client**: API calls کے لیے
- **Auth Manager**: Login/logout/token management
- **Storage Manager**: localStorage/chrome.storage management
- **Event Bus**: Inter-component communication
- **Logger**: Logging utility

### 2. Site Extensions (`src/sites/`)
ہر site کا اپنا folder:
- **content.js**: Site-specific DOM manipulation اور logic
- **config.js**: Site-specific configuration (selectors, URLs, etc.)

### 3. Global Config (`config/config.js`)
Extension-wide settings:
- API endpoints
- Feature flags
- UI settings

## Adding a New Site

### Quick Start

1. **Create folder:**
   ```bash
   mkdir src/sites/new-site-name
   ```

2. **Copy template:**
   ```bash
   cp src/sites/_template/* src/sites/new-site-name/
   ```

3. **Update files:**
   - Edit `src/sites/new-site-name/config.js` with site details
   - Edit `src/sites/new-site-name/content.js` with site logic

4. **Update manifest.json:**
   Add new content_script entry:
   ```json
   {
     "name": "New Site Extension",
     "matches": ["https://new-site.com/*"],
     "js": ["jquery.js", "jquery_ui.js", "src/sites/new-site-name/content.js"],
     "css": ["design.css"]
   }
   ```

## Best Practices

1. **Site-Specific Code**: ہر site کی specific logic اسی site کے folder میں رکھیں
2. **Shared Code**: Common functionality `src/core/` میں رکھیں
3. **Configuration**: Site-specific config `config.js` میں، global config `config/config.js` میں
4. **Naming**: Site folders کا نام واضح اور descriptive ہونا چاہیے
5. **Documentation**: ہر site کے folder میں README.md add کریں (optional)

## Migration from Old Structure

اگر آپ کے پاس پہلے سے `content.js` میں code ہے:
1. اسے `src/sites/taacaa/content.js` میں move کریں
2. Site-specific parts identify کریں
3. Common parts کو `src/core/` میں move کریں
4. `manifest.json` update کریں

## Example: Multiple Sites

```json
// manifest.json
"content_scripts": [
  {
    "name": "TAA CAA",
    "matches": ["https://taacaa.jp/*"],
    "js": ["jquery.js", "jquery_ui.js", "src/sites/taacaa/content.js"],
    "css": ["design.css"]
  },
  {
    "name": "Another Auction Site",
    "matches": ["https://another-auction.com/*"],
    "js": ["jquery.js", "jquery_ui.js", "src/sites/another-auction/content.js"],
    "css": ["design.css"]
  }
]
```

## Benefits

✅ **Modular**: ہر site الگ الگ maintain ہوتی ہے  
✅ **Scalable**: نئی sites easily add ہو سکتی ہیں  
✅ **Maintainable**: Code organized اور easy to find  
✅ **Reusable**: Common code share ہوتا ہے  
✅ **Clean**: Site-specific code isolated ہے  
