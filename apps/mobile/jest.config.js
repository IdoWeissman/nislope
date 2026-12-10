/**
 * Screen tests (src/__tests__/*.test.tsx): each screen rendered with React Native Testing Library
 * against mocked GraphQL responses, in its loading, empty, error and loaded states. Plain
 * TypeScript helpers stay on Vitest (vitest.config.ts, *.test.ts).
 */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/src/__tests__/setup.tsx'],
};
