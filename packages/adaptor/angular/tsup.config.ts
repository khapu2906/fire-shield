import { cpSync, rmSync } from 'node:fs';
import { defineConfig } from 'tsup';

// lib/ is first compiled by the Angular compiler into build/ (see tsconfig.lib.json). Bundling
// lib/ directly would drop the metadata that Angular applications need to use the package.
export default defineConfig({
  entry: ['build/index.js'],
  format: ['cjs', 'esm'],
  clean: true,
  external: ['@angular/core', '@angular/common', '@angular/router', 'rxjs', '@fire-shield/core'],
  sourcemap: true,
  // The Angular linker in an app build finds what to compile by the literal "ɵɵngDeclare" text,
  // which esbuild would otherwise escape. es2020 also turns "static {}" blocks, which older
  // Angular builds cannot parse, into plain assignments.
  target: 'es2020',
  esbuildOptions(options) {
    options.charset = 'utf8';
  },
  // The declarations written by the Angular compiler declare the directives to the app compiler.
  onSuccess: async () => {
    cpSync('build', 'dist', { recursive: true, filter: (path) => !/\.js(\.map)?$/.test(path) });
    // Leave nothing behind: the release script refuses ignored files under packages/.
    rmSync('build', { recursive: true, force: true });
  },
});
