import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      'apps/api/src/generated/**',
      'apps/api/src/graphql/__generated__/**',
      'apps/web/src/gql/**',
      'apps/mobile/src/gql/**',
      'apps/mobile/.expo/**',
      'apps/mobile/expo-env.d.ts',
      '**/qa-output/**',
      // vendored agent skills (bundled third-party scripts)
      '.agents/skills/**',
      '.claude/skills/impeccable/**',
      '.github/skills/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/api/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Repo scripts run in Node; Playwright scripts also run code in the page (page.evaluate).
    files: ['scripts/**/*.mjs', '.claude/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // The phone app (Expo / React Native): hooks rules as on the web; no Fast Refresh plugin.
    files: ['apps/mobile/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['apps/mobile/*.{js,ts}', 'apps/mobile/scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Config plugins of the phone app's local native modules: CommonJS, loaded by Expo in Node.
    files: ['apps/mobile/modules/*/app.plugin.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
);
