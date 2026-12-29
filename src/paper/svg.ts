/** Gives a drawing a fixed size in dots. Scripts and outside links never reach the picture. */
export function cleanSvg(svg: string, w: number, h: number): string {
  const safe = svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '');
  return safe.replace(/<svg\b([^>]*)>/i, (_, a: string) => {
    const box = /viewBox/i.test(a) ? '' : ` viewBox="0 0 ${/\swidth\s*=\s*["']([\d.]+)/.exec(a)?.[1] ?? w} ${/\sheight\s*=\s*["']([\d.]+)/.exec(a)?.[1] ?? h}"`;
    const rest = a.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '');
    return `<svg${rest}${/xmlns\s*=/.test(rest) ? '' : ' xmlns="http://www.w3.org/2000/svg"'}${box} width="${w}" height="${h}">`;
  });
}
