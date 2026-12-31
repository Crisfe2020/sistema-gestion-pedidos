import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['**/dist/', '**/dist-local/', 'coverage/', 'docs/', 'escritorio/app/', 'escritorio/salida/', 'movil/android/', 'playwright-report/', 'test-results/'] },
  { files: ['**/*.{js,jsx}'], ...js.configs.recommended },
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, __MODO_LOCAL__: 'readonly' },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
  { files: ['web/**/*.{js,jsx}'], ...hooks.configs.flat['recommended-latest'] },
];
