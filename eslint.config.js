import js from '@eslint/js';
import tseslint from '@typescript-eslint/eslint-plugin';
import globals from 'globals';

const tsRecommended = tseslint.configs['flat/recommended'].map((config) => ({
  ...config,
  files: ['**/*.ts'],
}));

export default [
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      '.vite/**',
      '.agents/**',
      '.claude/**',
    ],
  },
  js.configs.recommended,
  ...tsRecommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2022,
      },
    },
  },
  {
    files: ['src/sim/**/*.ts'],
    rules: {
      // no-restricted-globals does not match member expressions; target the
      // actual property accesses so nondeterministic sources fail lint.
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG in src/sim/rng.ts.' },
        { object: 'Date', property: 'now', message: 'Simulation time must come from world tick state.' },
        {
          object: 'performance',
          property: 'now',
          message: 'Simulation time must come from world tick state.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: ['**/render/**', '**/audio/**', '**/ui/**', '**/telemetry/**', 'pixi.js'],
        },
      ],
    },
  },
  {
    // Benchmark timing harness intentionally measures wall-clock latency.
    files: ['src/sim/metrics/**/*.ts'],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
];
