/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const skip = /^(SPDX|eslint|@ts|prettier|istanbul|c8|v8|vitest|#region|#endregion)/;

const fail = (context, comment, message) => {
  context.report({ loc: comment.loc, message });
};

export const commentStyle = {
  rules: {
    lowercase: {
      meta: { type: 'problem', schema: [] },
      create(context) {
        return {
          Program() {
            for (const comment of context.sourceCode.getAllComments()) {
              const text = comment.value.replace(/^\*+|\n\s*\*/g, ' ').trim();

              if (skip.test(text)) {
                continue;
              }

              if (/\p{Lu}/u.test(text)) {
                fail(context, comment, 'comments must be lowercase');
              } else if (/\p{L}-\p{L}/u.test(text) || / - /.test(text)) {
                fail(context, comment, 'no hyphens between words');
              } else if (/\p{Extended_Pictographic}/u.test(text)) {
                fail(context, comment, 'no emojis');
              }
            }
          },
        };
      },
    },
  },
};

const typeChecked = tseslint.configs.strictTypeChecked.map((config) => ({
  ...config,
  files: ['**/*.{ts,tsx}'],
}));

export default tseslint.config(
  {
    ignores: ['dist', 'coverage', 'node_modules', 'playwright-report', 'test-results', 'public'],
  },
  js.configs.recommended,
  ...typeChecked,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json', './tsconfig.test.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      mids: commentStyle,
      react,
      'react-hooks': reactHooks,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      'mids/lowercase': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'react/no-danger': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/rules-of-hooks': 'error',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      globals: { ...globals.node },
    },
    plugins: {
      mids: commentStyle,
    },
    rules: {
      'mids/lowercase': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
    },
  },
);
