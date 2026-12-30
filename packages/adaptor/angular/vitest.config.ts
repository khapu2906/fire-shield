import { defineConfig } from 'vitest/config';

// The workspace root holds a newer Angular for other purposes. The libraries hoisted there
// (platform-browser) must use the same @angular/core as this package, so inline and dedupe them.
export default defineConfig({
  resolve: {
    dedupe: ['@angular/core', '@angular/common', '@angular/compiler', '@angular/platform-browser'],
  },
  test: {
    server: { deps: { inline: [/@angular\//, /fire-shield\/node_modules/, /packages\/adaptor\/angular\/dist/] } },
  },
});
