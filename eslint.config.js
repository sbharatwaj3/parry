import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const nodeGlobals = Object.fromEntries(
  ['process', 'console', 'URL', 'setTimeout', 'clearTimeout', 'fetch', 'Buffer', 'require', '__dirname', 'exports', 'performance', 'KeyboardEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'location', 'innerWidth', 'scrollX', 'scrollY', 'visualViewport', 'structuredClone'].map((g) => [g, 'readonly']),
);

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      eqeqeq: 'error',
      'prefer-const': 'error',
    },
  },
  {
    // The core must stay free of the DOM so it can run anywhere, including tests.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'performance', 'navigator'],
      'no-restricted-syntax': [
        'error',
        { selector: "MemberExpression[object.name='Math'][property.name='random']", message: 'Use the seeded Rng in core.' },
      ],
    },
  },
  {
    files: ['tests/**/*.ts'],
    rules: {
      // fast-check 5 reports through a promise: without await, a failure gets lost.
      'no-restricted-syntax': ['error', { selector: "ExpressionStatement > CallExpression[callee.object.name='fc'][callee.property.name='assert']", message: 'Await fc.assert.' }],
    },
  },
  {
    files: ['**/*.mjs', '**/*.cjs'],
    languageOptions: { globals: { ...nodeGlobals, window: 'readonly', document: 'readonly', localStorage: 'readonly' } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
