module.exports = function (api) {
  api.cache(true);
  return {
    // Adds the Worklets plugin that Reanimated 4 needs.
    presets: ['babel-preset-expo'],
  };
};
