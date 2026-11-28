module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', {jsxImportSource: 'nativewind'}]],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./src'],
          alias: {
            '@': './src',
            '@app': './src/app',
            '@design': './src/design-system',
            '@engine': './src/engine',
            '@features': './src/features',
          },
        },
      ],
      'react-native-reanimated/plugin',
    ],
  };
};
