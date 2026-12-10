const { getDefaultConfig } = require('expo/metro-config');
const { withNativewind } = require('nativewind/metro');

const config = withNativewind(getDefaultConfig(__dirname), {
  inlineRem: 16,
});

const existingBlockList = Array.isArray(config.resolver?.blockList)
  ? config.resolver.blockList
  : config.resolver?.blockList
    ? [config.resolver.blockList]
    : [];

config.resolver = {
  ...config.resolver,
  blockList: [
    ...existingBlockList,
    /[\\/]android[\\/](?:build|app[\\/]build|\.gradle|\.cxx)(?:[\\/]|$)/,
    /[\\/]ios[\\/](?:Pods|build)(?:[\\/]|$)/,
    /[\\/]\.git(?:[\\/]|$)/,
  ],
};

module.exports = config;
