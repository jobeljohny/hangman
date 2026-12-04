// Learn more: https://docs.expo.dev/guides/customizing-metro/
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// @hangman/shared lives outside the project root (source-only, resolved via the tsconfig `paths`
// alias). Metro only bundles files inside watched folders.
config.watchFolders = [path.resolve(__dirname, '../shared')];

module.exports = config;
