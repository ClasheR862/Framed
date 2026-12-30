/**
 * Expo config.
 *
 * app.json stays the single source of truth; this wrapper only injects a base path when
 * the web build is going to be hosted under a subpath (GitHub Pages serves project sites
 * from https://<user>.github.io/<repo>/, so every bundled asset needs that prefix).
 *
 *   PAGES_BASE_URL=/Framed/ npx expo export --platform web --output-dir build
 */
const appJson = require('./app.json');

const baseUrl = process.env.PAGES_BASE_URL;

module.exports = ({ config }) => ({
  ...appJson.expo,
  ...config,
  experiments: {
    ...(appJson.expo.experiments ?? {}),
    ...(baseUrl ? { baseUrl } : {}),
  },
});
