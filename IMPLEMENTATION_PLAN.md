# Implementation Plan: Merging Chrome Extensions

## Quick Start Implementation Steps

### Phase 1: Setup (Day 1)

1. **Create new directory structure**
   ```bash
   mkdir -p src/{core/{auth,api,storage,events,logger},features,content,background,popup,utils}
   mkdir -p assets/{icons,images} styles config
   ```

2. **Copy core files** (already created):
   - `src/core/auth/auth-manager.js`
   - `src/core/storage/storage-manager.js`
   - `src/core/api/api-client.js`
   - `src/core/events/event-bus.js`
   - `src/core/logger/logger.js`
   - `src/content/content-main.js`

3. **Update manifest.json** to include new structure

### Phase 2: Refactor Existing Code (Day 2-3)

1. **Extract login functionality** from current `content.js`
2. **Create feature module** for bid display
3. **Integrate with core services**

### Phase 3: Add New Features (Day 4-5)

1. **Create feature templates**
2. **Add feature configuration**
3. **Test feature isolation**

### Phase 4: Testing & Polish (Day 6-7)

1. **Unit tests**
2. **Integration tests**
3. **User testing**

---

## File Migration Checklist

### Current Files → New Structure

- [ ] `content.js` → `src/features/bid-display/bid-display.js`
- [ ] `background.js` → `src/background/background-main.js`
- [ ] `popup.js` → `src/popup/popup.js`
- [ ] `popup.html` → `src/popup/popup.html`
- [ ] `design.css` → `styles/features.css`
- [ ] `jquery.js` → Keep in root or use CDN
- [ ] `jquery_ui.js` → Keep in root or use CDN

---

## Next Immediate Actions

1. **Review the core modules** created
2. **Update manifest.json** to load new structure
3. **Refactor content.js** to use new architecture
4. **Test authentication flow**
5. **Add remaining features one by one**

---

## Example: How to Use Core Services in Features

```javascript
// In a feature file
(function() {
  const core = window.ExtensionCore;
  
  async function initFeature() {
    // Check authentication
    const isAuth = await core.auth.isAuthenticated();
    if (!isAuth) {
      core.logger.warn('Feature requires authentication');
      return;
    }
    
    // Make API call
    try {
      const data = await core.api.get('/api/endpoint');
      // Use data
    } catch (error) {
      core.logger.error('API call failed', error);
    }
    
    // Listen to events
    core.eventBus.on('auth:logout-success', () => {
      // Clean up feature
    });
  }
  
  initFeature();
})();
```
