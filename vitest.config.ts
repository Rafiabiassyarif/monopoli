import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60000,
    // server tes di-spawn paralel (tsx) → di Windows start-nya bisa >10 dtk saat beban tinggi
    hookTimeout: 30000,
  },
});
