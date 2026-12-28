import { POST, UPLOAD } from '../utils/api';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
export async function pdf(file) {
  const js = await import('pdfjs-dist');
  js.GlobalWorkerOptions.workerSrc = workerSrc;
  return js.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    maxImageSize: 45000000,
  }).promise;
}
export async function raster(page) {
  const v = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 2100 / Math.max(v.width, v.height) });
  const c = document.createElement('canvas');
  c.width = viewport.width;
  c.height = viewport.height;
  await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
  return c;
}
export async function kind(file) {
  if (!file.size || file.size > 25 * 1024 * 1024) throw Error('Choose a file up to 25 MB');
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const ext = file.name.toLowerCase().split('.').pop();
  const sig = {
    pdf: [37, 80, 68, 70, 45],
    docx: [80, 75, 3, 4],
    png: [137, 80, 78, 71, 13, 10, 26, 10],
    jpg: [255, 216, 255],
    jpeg: [255, 216, 255],
  };
  if (!Object.hasOwn(sig, ext) || !sig[ext].every((b, i) => b === bytes[i]))
    throw Error('Unsupported or damaged file');
  return ext;
}
function arrange(items, width) {
  const parts = items
    .filter((i) => i.str?.trim())
    .map((i) => ({ x: i.transform[4], y: i.transform[5], s: i.str, w: i.width }));
  const start = (p) => /^\s*(?:Q\s*)?\d+[.)]/i.test(p.s);
  const split =
    parts.some((p) => start(p) && p.x > width * 0.46 && p.x < width * 0.65) &&
    parts.some((p) => start(p) && p.x < width * 0.25) &&
    !parts.some((p) => p.x < width * 0.4 && p.x + p.w > width * 0.59);
  return (
    split ? [parts.filter((p) => p.x < width * 0.46), parts.filter((p) => p.x >= width * 0.46)] : [parts]
  )
    .map((col) => {
      const lines = [];
      for (const p of col.sort((a, b) => b.y - a.y)) {
        if (!lines.length || Math.abs(lines.at(-1)[0].y - p.y) > 3) lines.push([]);
        lines.at(-1).push(p);
      }
      return lines
        .map((row) =>
          row
            .sort((a, b) => a.x - b.x)
            .map((p) => p.s)
            .join(' '),
        )
        .join('\n');
    })
    .join('\n');
}
async function ocr(source) {
  const { createWorker } = await import('tesseract.js');
  const base = location.origin + '/omr-ocr/';
  const worker = await createWorker('eng', 1, {
    workerPath: base + 'worker.min.js',
    corePath: base + 'tesseract-core-lstm.wasm.js',
    langPath: base,
    workerBlobURL: false,
    cacheMethod: 'none',
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    return (await worker.recognize(source)).data.text;
  } finally {
    await worker.terminate();
  }
}
export async function extract(file, text, subject) {
  if (file) {
    const type = await kind(file);
    if (type === 'docx') {
      const body = new FormData();
      body.append('file', file);
      body.append('subject', subject);
      return (await UPLOAD('/questions/upload-document', body)).questions;
    }
    if (type === 'pdf') {
      const doc = await pdf(file);
      try {
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const lines = arrange((await page.getTextContent()).items, page.getViewport({ scale: 1 }).width);
          text += '\n' + (lines.trim().length > 35 ? lines : await ocr(await raster(page)));
          page.cleanup();
        }
      } finally {
        await doc.destroy();
      }
    } else text += '\n' + (await ocr(file));
  }
  return (await POST('/questions/extract-text', { text, subject })).questions;
}
