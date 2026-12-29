import type { PDFDocumentProxy } from 'pdfjs-dist';

declare const __PDF__: boolean;
/** У збірці одним файлом читача PDF немає: він важить більше за весь додаток. */
export const PDF = __PDF__;
export const isPdf = (f: File) => PDF && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name));

const at = (dir: string) => new URL(`pdf/${dir}/`, document.baseURI).href;
/** Читач вантажиться лише тоді, коли відкрили PDF. Збірка legacy працює й на старіших телефонах. */
export async function openPdf(b: Blob): Promise<PDFDocumentProxy> {
  const [lib, worker] = await (__PDF__ ? Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]) : Promise.reject(new Error('pdf')));
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib.getDocument({ data: new Uint8Array(await b.arrayBuffer()), cMapUrl: at('cmaps'), standardFontDataUrl: at('standard_fonts'), wasmUrl: at('wasm'), iccUrl: at('iccs') }).promise;
}

/** Сторінка картинкою: досить велика, щоб прочитати рукопис, і не завелика для пам'яті телефона. */
export async function pageImage(doc: PDFDocumentProxy, n: number, side = 3600): Promise<Blob> {
  const page = await doc.getPage(n), one = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: side / Math.max(one.width, one.height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport, background: '#fff' }).promise;
  page.cleanup();
  return new Promise((ok, no) => canvas.toBlob((b) => { canvas.width = 0; if (b) ok(b); else no(new Error('blob')); }, 'image/jpeg', 0.9));
}
