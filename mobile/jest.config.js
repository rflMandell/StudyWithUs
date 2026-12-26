const jestExpoPreset = require('jest-expo/jest-preset');
const babelJestTransform = jestExpoPreset.transform['\\.[jt]sx?$'];
const babelJestOptions = Array.isArray(babelJestTransform) ? babelJestTransform[1] : {};

module.exports = {
  preset: 'jest-expo',
  transform: {
    ...jestExpoPreset.transform,
    '\\.[jt]sx?$': [
      'babel-jest',
      {
        ...babelJestOptions,
        caller: {
          ...babelJestOptions.caller,
          preserveEnvVars: true,
        },
      },
    ],
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testTimeout: 15000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@studywithus/shared$': '<rootDir>/../packages/shared/dist/index.js',
    '^@studywithus/shared/(.*)$': '<rootDir>/../packages/shared/dist/$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|react-native-gesture-handler|react-native-reanimated|react-native-purchases|lucide-react-native|axios|@tanstack/.*)',
  ],
  testMatch: ['<rootDir>/src/__tests__/**/*.test.(ts|tsx)'],
};
