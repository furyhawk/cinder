module.exports = {
  env: {
    browser: true,
    node: true,
    es2022: true,
  },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint', 'import'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  overrides: [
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
            patterns: [
              '**/render/**',
              '**/audio/**',
              '**/ui/**',
              '**/telemetry/**',
              'pixi.js',
            ],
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
  ],
};
