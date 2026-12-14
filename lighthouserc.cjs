const { chromium } = require('@playwright/test');

module.exports = {
  ci: {
    collect: {
      chromePath: process.env.CHROME_PATH || chromium.executablePath(),
      startServerCommand: 'node scripts/serve-static.mjs',
      url: ['/', '/experience', '/projects', '/contact'].map(path => 'http://127.0.0.1:4173' + path),
      numberOfRuns: 3
    },
    assert: {
      aggregationMethod: 'median',
      assertions: {
        'categories:performance': ['warn', { minScore: 0.9 }],
        'categories:accessibility': ['error', { minScore: 0.95 }],
        'categories:seo': ['error', { minScore: 0.95 }],
        'categories:best-practices': ['warn', { minScore: 0.95 }]
      }
    }
  }
};
