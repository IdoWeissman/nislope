import { defineConfig } from 'vitest/config';

/** Unit tests for plain TypeScript (tokens, formatting). Screens are checked with Expo web QA. */
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
