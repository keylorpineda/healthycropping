const path = require('path');

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/src', '<rootDir>/plugins'],
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Not in the package `exports` since SDK 53; jest.setup.ts mocks it by its file path.
    '^expo-font/build/ExpoFontLoader$': path.join(
      path.dirname(require.resolve('expo-font/package.json')),
      'build/ExpoFontLoader.js',
    ),
  },
  transformIgnorePatterns: [
    'node_modules[\\\\/](?!.*(@react-native|react-native|expo|@expo|react-navigation|@react-navigation|@testing-library|zustand|react-i18next))',
  ],
};
