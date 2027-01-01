import {
  defineConfig,
  globalIgnores,
  js,
  jsxA11yPlugin,
  reactHooksPlugin,
  reactPlugin,
  ts,
} from '@rslint/core';

export default defineConfig([
  globalIgnores(['dist/**', '.agents/**', 'public/opencv/**', 'test-results/**', 'playwright-report/**', 'coverage/**']),
  js.configs.recommended,
  ts.configs.recommended,
  reactPlugin.configs.recommended,
  reactHooksPlugin.configs.recommended,
  jsxA11yPlugin.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports', fixStyle: 'inline-type-imports' }],
    },
  },
  {
    files: ['src/workers/**/*.ts', 'src/**/*.d.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    // Native <dialog> handles focus trapping and Escape; clicking its backdrop
    // is an intentional supplementary pointer shortcut.
    files: ['src/components/ui/dialog.tsx'],
    rules: {
      'jsx-a11y/click-events-have-key-events': 'off',
      'jsx-a11y/no-noninteractive-element-interactions': 'off',
    },
  },
  {
    // React Three Fiber renders Three.js elements, whose JSX props (position,
    // intensity, args, ...) are not DOM attributes. Both 3D views are drag
    // surfaces that also support arrow-key rotation.
    files: ['src/features/targets/SheetPreview.tsx', 'src/features/home/ProjectionScene.tsx'],
    rules: {
      'react/no-unknown-property': 'off',
      'jsx-a11y/no-noninteractive-element-interactions': 'off',
      'jsx-a11y/no-noninteractive-tabindex': 'off',
    },
  },
]);
