export type Rendered = { blob: Blob; width: number; height: number; title: string; notes: string; missing: string[]; /** The words on it, line by line. */ words?: string };
export type Report = (done: number, total: number) => void;
/** Wide enough for a full HD board without making a 40-slide deck huge. */
export const SLIDE_WIDTH = 1600;
export const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('This browser could not save the slide as a picture.'))), 'image/webp', 0.86),
  );
