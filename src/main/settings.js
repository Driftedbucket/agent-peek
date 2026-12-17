const fs = require('fs');
const path = require('path');

const DEFAULTS = { muted: false };

// Small JSON settings file; a missing or corrupt file falls back to defaults.
function createSettings(dir) {
  const file = path.join(dir, 'settings.json');
  let data = { ...DEFAULTS };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (parsed && typeof parsed === 'object') data = { ...DEFAULTS, ...parsed };
  } catch { /* defaults */ }

  return {
    get: (key) => data[key],
    set(key, value) {
      data[key] = value;
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify(data, null, 2));
      } catch (err) {
        console.error('agent-peek: could not save settings:', err.message);
      }
      return value;
    },
  };
}

module.exports = { createSettings };
