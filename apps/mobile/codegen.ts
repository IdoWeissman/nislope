import type { CodegenConfig } from '@graphql-codegen/cli';

/** Same settings as apps/web/codegen.ts: the API schema is the one source of truth. */
const config: CodegenConfig = {
  schema: '../api/schema.graphql',
  documents: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}', '!src/gql/**'],
  ignoreNoDocuments: true,
  generates: {
    'src/gql/': {
      preset: 'client',
      presetConfig: { fragmentMasking: false },
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        nonOptionalTypename: true,
        scalars: { Date: 'string', DateTime: 'string' },
      },
    },
  },
};

export default config;
