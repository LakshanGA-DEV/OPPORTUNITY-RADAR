import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'public/landing.js', 'node_modules/**', 'drizzle/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**', '.data/**'] },
  ...next,
  ...ts,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
];
export default config;
