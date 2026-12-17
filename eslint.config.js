import js from '@eslint/js';

export default [
  {
    ignores: ['dist/**', 'desktop/release/**', 'desktop/node_modules/**'],
  },
  {
    files: ['**/*.js'],
    ...js.configs.recommended,
  },
];
