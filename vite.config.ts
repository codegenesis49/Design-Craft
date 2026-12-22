import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  test: {
    environment: 'node',
    setupFiles: ['src/tests/setup-bank.ts'],
    include: ['src/tests/**/*.test.{ts,tsx}'],
  },
} as any);
