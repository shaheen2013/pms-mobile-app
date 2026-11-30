module.exports = {
  projects: ['android', 'ios'].map((platform) => ({
    preset: `jest-expo/${platform}`,
    displayName: platform,
    testMatch: ['<rootDir>/tests/**/*.test.[jt]s?(x)'],
    clearMocks: true,
    moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  })),
  collectCoverageFrom: ['src/lib/api/**/*.ts', 'src/features/auth/validation.ts', 'src/lib/appearance.ts'],
  coverageDirectory: 'coverage',
};
