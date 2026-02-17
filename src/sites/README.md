# Site Extensions Structure

یہ folder مختلف websites کے لیے الگ الگ extensions رکھنے کے لیے ہے۔ ہر site کا اپنا content script اور configuration file ہوتا ہے۔

## Folder Structure

```
src/sites/
├── _template/          # Template files for new sites
│   ├── content.js      # Template content script
│   └── config.js        # Template configuration
├── taacaa/             # TAA CAA site extension
│   ├── content.js      # TAA CAA specific logic
│   └── config.js       # TAA CAA configuration
└── README.md           # This file
```

## نئی Site Extension بنانے کا طریقہ

### Step 1: نئی Site Folder بنائیں

```bash
mkdir src/sites/your-site-name
```

### Step 2: Template Files Copy کریں

```bash
cp src/sites/_template/content.js src/sites/your-site-name/content.js
cp src/sites/_template/config.js src/sites/your-site-name/config.js
```

### Step 3: Site-Specific Code لکھیں

`content.js` میں:
- Site کی DOM structure کے مطابق selectors update کریں
- Site-specific logic add کریں
- Login/Logout functions customize کریں (اگر needed)

`config.js` میں:
- Site name, URL update کریں
- DOM selectors define کریں
- Page URLs add کریں

### Step 4: Manifest.json میں Add کریں

`manifest.json` کے `content_scripts` array میں نئی entry add کریں:

```json
{
  "name": "Your Site Extension",
  "matches": ["https://your-site.com/*"],
  "js": ["jquery.js", "jquery_ui.js", "src/sites/your-site-name/content.js"],
  "css": ["design.css"]
}
```

## Shared Code

Common functionality کے لیے:
- `src/core/` - Core services (auth, API, storage, etc.)
- `src/utils/` - Utility functions
- `config/config.js` - Global configuration

## Example: نئی Site Add کرنا

فرض کریں آپ کو `example.com` کے لیے extension بنانی ہے:

1. **Folder بنائیں:**
   ```
   src/sites/example/
   ```

2. **Files copy کریں:**
   - `_template/content.js` → `example/content.js`
   - `_template/config.js` → `example/config.js`

3. **Code update کریں:**
   - `example/config.js` میں site details update کریں
   - `example/content.js` میں site-specific logic add کریں

4. **Manifest update کریں:**
   ```json
   {
     "name": "Example Site Extension",
     "matches": ["https://example.com/*"],
     "js": ["jquery.js", "jquery_ui.js", "src/sites/example/content.js"],
     "css": ["design.css"]
   }
   ```

## Notes

- ہر site کا content script الگ الگ run ہوتا ہے
- Shared authentication localStorage استعمال کرتا ہے
- ہر site کی اپنی configuration ہوتی ہے
- Template files reference کے لیے ہیں، انہیں directly use نہ کریں
