import { defineConfig } from 'vite';

// Plain ES-module site: no React plugin, no Tailwind, no single-file inlining,
// no TypeScript. Fonts are served from public/fonts as woff2.
export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'dist',
  },
});
