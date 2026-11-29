import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Testes das contas do app (stats, dieta, mapa do corpo, datas). Rodam no
// Node, sem React Native: `npm test`.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'react-native-body-highlighter': fileURLToPath(new URL('./tests/stub-body.ts', import.meta.url)),
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
