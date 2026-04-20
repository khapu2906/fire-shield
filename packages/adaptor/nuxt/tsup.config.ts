import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: ['lib/index.ts', 'lib/composables.ts'],
    format: ['cjs', 'esm'],
    dts: true,
    clean: true,
    tsconfig: 'tsconfig.module.json',
    external: ['nuxt', '@nuxt/kit', '@nuxt/schema', 'h3', '@fire-shield/core', 'vue', '#app'],
    sourcemap: true,
  },
  {
    entry: ['lib/module.ts'],
    format: ['esm'],
    dts: true,
    clean: false,
    tsconfig: 'tsconfig.module.json',
    external: ['nuxt', '@nuxt/kit', '@nuxt/schema', 'h3', '@fire-shield/core', 'vue', '#app'],
    sourcemap: true,
  },
]);
