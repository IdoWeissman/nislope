import { defineConfig } from 'vitest/config';

/** Unit tests for plain TypeScript (tokens, formatting) and the local native modules' config plugins. Screens are checked with Expo web QA. */
export default defineConfig({ test: { include: ['src/**/*.test.ts', 'modules/**/*.test.ts'] } });
