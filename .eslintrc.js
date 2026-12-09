module.exports = {
  root: true,
  extends: ['@react-native'],
  ignorePatterns: [
    'node_modules/',
    'android/',
    'ios/',
    'videos/',
    'scripts/',
    'src/engine/sandbox/generated/',
  ],
  rules: {
    'react-native/no-inline-styles': 'off',
    'react/no-unstable-nested-components': 'off',
    'curly': 'off',
    'no-void': 'off',
    'no-bitwise': 'off',
    'no-catch-shadow': 'off',
  },
};
