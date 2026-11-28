module.exports = {
  preset: '@react-native/jest-preset',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@app/(.*)$': '<rootDir>/src/app/$1',
    '^@design/(.*)$': '<rootDir>/src/design-system/$1',
    '^@engine/(.*)$': '<rootDir>/src/engine/$1',
    '^@features/(.*)$': '<rootDir>/src/features/$1',
  },
};
