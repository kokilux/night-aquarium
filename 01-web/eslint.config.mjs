// Minimal gate: catch the bug classes this codebase has actually hit
// (unused imports, dead code, obvious mistakes) without fighting its
// deliberately dense style.
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'app-dist/**',
      'sw.js',
      'index.html',
      'yoru-no-suizokukan.html',
      'DESIGN_GALLERY.html',
      'game.bundle.js',
      'preview-data/**',
      'test-results/**',
      'tests/archive-2.6/**',
      'tests/archive-retired/**',
      'tools/thumb-render.bundle.js',
    ],
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, ...(globals.serviceworker||{}), __game: 'readonly', __YORU_RELEASE__: 'readonly' },
    },
    rules: {
      // The codebase intentionally catches with an empty handler on best-effort saves.
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      'no-constant-condition': ['error', { checkLoops: false }],
    },
  },
];
