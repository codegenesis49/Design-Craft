// Two or four copies of a small sheet on each piece of A4, with lines to cut
// along. The words stay words, so the file can still be searched.
import { PDFDocument, rgb } from '@cantoo/pdf-lib';

export async function shareSheet(bytes: Uint8Array, copies: 2 | 4 | number): Promise<Uint8Array> {
  const from = await PDFDocument.load(bytes), pdf = await PDFDocument.create();
  const [w, h] = copies === 2 ? [841.89, 595.28] : [595.28, 841.89];
  const line = { thickness: 0.6, color: rgb(0.55, 0.55, 0.55), dashArray: [4, 4] };
  for (const small of await pdf.embedPages(from.getPages())) {
    const page = pdf.addPage([w, h]);
    for (let n = 0; n < copies; n++) page.drawPage(small, { x: (n % 2) * (w / 2), y: copies === 2 ? 0 : n < 2 ? h / 2 : 0 });
    page.drawLine({ start: { x: w / 2, y: 12 }, end: { x: w / 2, y: h - 12 }, ...line });
    if (copies === 4) page.drawLine({ start: { x: 12, y: h / 2 }, end: { x: w - 12, y: h / 2 }, ...line });
  }
  pdf.setTitle(from.getTitle() ?? '', { showInWindowTitleBar: true });
  pdf.setSubject(from.getSubject() ?? ''); pdf.setAuthor('ITCraft Lab'); pdf.setCreator('ITCraft Lab'); pdf.setProducer('ITCraft Lab'); pdf.setLanguage('en-GB');
  return pdf.save();
}
