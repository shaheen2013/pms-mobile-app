module.exports = {
  projects: ['android', 'ios'].map((platform) => ({
    preset: `jest-expo/${platform}`,
    displayName: platform,
    testMatch: ['<rootDir>/tests/**/*.test.[jt]s?(x)'],
    clearMocks: true,
    setupFilesAfterEnv: ['<rootDir>/tests/setup.cjs'],
    transformIgnorePatterns: require(`jest-expo/${platform}/jest-preset`).transformIgnorePatterns.map((pattern) =>
      pattern.replace('(.pnpm|', '(.pnpm|@rn-primitives|nativewind|react-native-css|'),
    ),
    moduleNameMapper: {
      '^@/(.*)$': '<rootDir>/src/$1',
      '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
    },
  })),
  collectCoverageFrom: ['src/lib/api/**/*.ts', 'src/features/auth/validation.ts', 'src/lib/appearance.ts'],
  coverageDirectory: 'coverage',
};
