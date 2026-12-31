import { readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Шрифти, розкладки й розпаковувачі, які читач PDF бере за потреби: сканери часто стискають сторінки в JPEG 2000 чи JBIG2. */
const pdfParts: Plugin = {
  name: 'pdf-parts', apply: 'build',
  generateBundle() {
    for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) for (const f of readdirSync(`node_modules/pdfjs-dist/${d}`)) {
      if (!/quickjs/i.test(f)) this.emitFile({ type: 'asset', fileName: `pdf/${d}/${f}`, source: readFileSync(`node_modules/pdfjs-dist/${d}/${f}`) });
    }
  },
};

// SINGLE=1 збирає одну сторінку-файл для показу
export default defineConfig({
  base: './',
  plugins: [react(), ...(process.env.SINGLE ? [viteSingleFile()] : [pdfParts])],
  define: { __PDF__: JSON.stringify(!process.env.SINGLE) },
  build: { outDir: process.env.SINGLE ? 'dist-single' : 'dist', target: 'es2022' },
  test: { css: true, include: ['src/**/*.test.ts', 'e2e/cloud/*.test.ts'] },
  server: { port: 5178, strictPort: true },
});
