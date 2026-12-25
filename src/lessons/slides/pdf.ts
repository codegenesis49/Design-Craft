// Turns a PDF into one picture per page, in the teacher's own browser.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { SLIDE_WIDTH, toBlob, type Rendered, type Report } from './types';

const MAX_PAGES = 120;
export async function renderPdf(data: ArrayBuffer, report: Report): Promise<Rendered[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (e) {
    throw new Error((e as Error).name === 'PasswordException' ? 'This PDF has a password. Save a copy without one and try again.' : 'This PDF could not be read. Export it again and retry.');
  }
  if (pdf.numPages > MAX_PAGES) throw new Error(`This PDF has ${pdf.numPages} pages. Split it into parts of ${MAX_PAGES} pages or fewer.`);
  const out: Rendered[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    report(n, pdf.numPages);
    const page = await pdf.getPage(n);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: SLIDE_WIDTH / Math.max(size.width, size.height * 0.75) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const text = await page.getTextContent();
    // The largest text near the top is almost always the title.
    const lines = (text.items as { str?: string; height?: number; transform?: number[] }[]).filter((i) => i.str?.trim() && (i.transform?.[5] ?? 0) > size.height * 0.5);
    const big = Math.max(0, ...lines.map((i) => i.height ?? 0));
    const title = lines.filter((i) => (i.height ?? 0) > big * 0.9).map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    // Pieces on the same height are one line.
    const rows: { y: number; t: string }[] = [];
    for (const i of text.items as { str?: string; transform?: number[] }[]) {
      if (!i.str) continue;
      const y = i.transform?.[5] ?? 0, last = rows[rows.length - 1];
      if (last && Math.abs(last.y - y) < 3) last.t += i.str; else rows.push({ y, t: i.str });
    }
    const words = rows.map((r) => r.t.trim()).filter(Boolean).join('\n').slice(0, 7000);
    out.push({ words, blob: await toBlob(canvas), width: canvas.width, height: canvas.height, title, notes: '', missing: [] });
    page.cleanup();
  }
  await task.destroy();
  return out;
}
