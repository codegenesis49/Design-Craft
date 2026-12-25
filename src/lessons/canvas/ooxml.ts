// Writes slides as a PowerPoint file. Text, shapes, tables, pictures, notes
// and click-to-reveal answers are all real PowerPoint objects. This part is
// pure: it turns slides and ready pictures into the file's bytes.
import { strToU8, zipSync } from 'fflate';
import { boxOf, fontOf, labels, paint, themeOf, type Canvas, type Design, type Edge, type Obj, type Para, type ShapeObj, type TableObj } from './doc';
import { cornerOf } from './geom';

export type Page = { canvas: Canvas; notes: string; hidden?: boolean; number: number };
/** Pictures by the name used on the slide. Only types every PowerPoint opens. */
export type Pictures = Map<string, { data: Uint8Array; ext: 'png' | 'jpeg'; w: number; h: number }>;

const E = 9525; // one slide pixel
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
// eslint-disable-next-line no-control-regex
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const emu = (n: number) => Math.round(n * E);

export function buildPptx({ title, design, pages, pictures }: { title: string; design: Design; pages: Page[]; pictures: Pictures }): Uint8Array {
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  const put = (path: string, xml: string) => { files[path] = strToU8(HEAD + xml); };
  const W = pages[0]?.canvas.w ?? 1280, H = pages[0]?.canvas.h ?? 720;
  const media = new Map<string, string>();
  for (const [key, p] of pictures) { const name = `image${media.size + 1}.${p.ext}`; media.set(key, name); files['ppt/media/' + name] = [p.data, { level: 0 }]; }
  const theme = themeOf(design);
  const colour = (c: string | undefined, or = '#000000') => (paint(c, design) ?? or).replace('#', '');
  const solid = (c?: string, o = 1) => { const h = colour(c); const a = (h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1) * o; return `<a:solidFill><a:srgbClr val="${h.slice(0, 6).toUpperCase()}">${a < 0.999 ? `<a:alpha val="${Math.round(a * 100000)}"/>` : ''}</a:srgbClr></a:solidFill>`; };
  const grad = (g: { a: number; c: [string, number][] }) => `<a:gradFill><a:gsLst>${g.c.map(([c, at]) => `<a:gs pos="${Math.round(at * 100000)}"><a:srgbClr val="${colour(c).slice(0, 6)}"/></a:gs>`).join('')}</a:gsLst><a:lin ang="${Math.round((((g.a % 360) + 360) % 360) * 60000)}" scaled="0"/></a:gradFill>`;
  const edge = (l?: Edge | 0, tag = 'a:ln', extra = '') => (l ? `<${tag} w="${emu(l.w)}">${solid(l.c)}${l.d ? '<a:prstDash val="dash"/>' : ''}${extra}</${tag}>` : `<${tag}><a:noFill/></${tag}>`);
  const face = (f?: string) => esc(fontOf(f, design).split(',')[0].replace(/"/g, ''));

  const slides = pages.map((page, n) => {
    const rels: string[] = [];
    const rel = (type: string, target: string, outside = false) => { const id = `rId${rels.length + 1}`; rels.push(`<Relationship Id="${id}" Type="${REL}${type}" Target="${esc(target)}"${outside ? ' TargetMode="External"' : ''}/>`); return id; };
    rel('slideLayout', '../slideLayouts/slideLayout1.xml');
    rel('notesSlide', `../notesSlides/notesSlide${n + 1}.xml`);
    const link = (url?: string) => (url && /^https?:/i.test(url) ? `<a:hlinkClick r:id="${rel('hyperlink', url, true)}"/>` : '');
    const c = page.canvas;
    // A page of another shape sits in the middle at its largest.
    const k = Math.min(W / c.w, H / c.h), ox = (W - c.w * k) / 2, oy = (H - c.h * k) / 2;
    let next = 1;
    const reveals: { id: number; st: number; p?: number }[] = [];
    const xfrm = (o: { x: number; y: number; w: number; h: number; rot?: number; fx?: 1; fy?: 1 }, tag = 'a:xfrm') =>
      `<${tag}${o.rot ? ` rot="${Math.round(o.rot * 60000)}"` : ''}${o.fx ? ' flipH="1"' : ''}${o.fy ? ' flipV="1"' : ''}><a:off x="${emu(ox + o.x * k)}" y="${emu(oy + o.y * k)}"/><a:ext cx="${emu(Math.max(0, o.w * k))}" cy="${emu(Math.max(0, o.h * k))}"/></${tag}>`;
    const paras = (list: Para[]) => {
      const marks = labels(list);
      return list.map((p, i) => {
        const first = p.r[0] ?? { t: '' };
        const props = `<a:pPr${p.in ? ` marL="${emu(p.in * k)}"` : ''}${p.hg ? ` indent="${emu(p.hg * k)}"` : ''}${p.al ? ` algn="${{ c: 'ctr', r: 'r', j: 'just' }[p.al]}"` : ''}>${p.lh && p.lh !== 1 ? `<a:lnSpc><a:spcPct val="${Math.round(p.lh * 100000)}"/></a:lnSpc>` : ''}${p.sb ? `<a:spcBef><a:spcPts val="${Math.round(p.sb * k * 100)}"/></a:spcBef>` : ''}${p.sa ? `<a:spcAft><a:spcPts val="${Math.round(p.sa * k * 100)}"/></a:spcAft>` : ''}${
          p.bu?.startsWith('#') ? `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${({ '1.': 'arabicPeriod', '1)': 'arabicParenR', 'a.': 'alphaLcPeriod', 'a)': 'alphaLcParenR', 'A.': 'alphaUcPeriod', 'A)': 'alphaUcParenR' } as Record<string, string>)[p.bu.slice(1)] ?? 'arabicPeriod'}"/>` : marks[i] ? `<a:buChar char="${esc(marks[i])}"/>` : '<a:buNone/>'}</a:pPr>`;
        const look = (r: Para['r'][number], tag: string) => `<${tag} lang="en-GB" sz="${Math.max(100, Math.round((r.s ?? 18) * k * 100))}"${r.b ? ' b="1"' : ' b="0"'}${r.i ? ' i="1"' : ''}${r.u ? ' u="sng"' : ''} dirty="0">${solid(r.c ?? '@text')}${r.h ? `<a:highlight><a:srgbClr val="${colour(r.h).slice(0, 6)}"/></a:highlight>` : ''}<a:latin typeface="${face(r.f)}"/><a:cs typeface="${face(r.f)}"/>${tag === 'a:rPr' ? link(r.a) : ''}</${tag}>`;
        const runs = p.r.filter((r) => r.t).map((r) => r.t.split(/(‹#›|\n)/).filter(Boolean).map((t) => (t === '\n' ? '<a:br/>' : t === '‹#›' ? `<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum">${look(r, 'a:rPr')}<a:t>${page.number}</a:t></a:fld>` : `<a:r>${look(r, 'a:rPr')}<a:t>${esc(t)}</a:t></a:r>`)).join('')).join('');
        return `<a:p>${props}${runs}${look(first, 'a:endParaRPr')}</a:p>`;
      }).join('');
    };
    const custom = (p: NonNullable<ShapeObj['path']>) => {
      const cmds = p.d.match(/[MLCQZ][^MLCQZ]*/g) ?? [];
      const body = cmds.map((x) => { const v = (x.slice(1).match(/-?\d+(?:\.\d+)?/g) ?? []).map((q) => Math.round(Number(q))); const pts = v.flatMap((_, i) => (i % 2 ? [] : [`<a:pt x="${v[i]}" y="${v[i + 1]}"/>`])).join(''); const t = { M: 'moveTo', L: 'lnTo', C: 'cubicBezTo', Q: 'quadBezTo' }[x[0] as 'M']; return t ? `<a:${t}>${pts}</a:${t}>` : '<a:close/>'; }).join('');
      return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${Math.round(p.w)}" h="${Math.round(p.h)}">${body}</a:path></a:pathLst></a:custGeom>`;
    };
    const geom = (g = 'rect', rad?: number) => `<a:prstGeom prst="${/^[A-Za-z0-9]+$/.test(g) ? g.replace('isosTriangle', 'triangle') : 'rect'}"><a:avLst>${g === 'roundRect' ? `<a:gd name="adj" fmla="val ${Math.round(cornerOf(g, rad) * 100000)}"/>` : ''}</a:avLst></a:prstGeom>`;
    const one = (o: Obj): string => {
      const id = ++next;
      if (o.st) reveals.push({ id, st: o.st });
      const nv = (tag: string, kind: string, inner = '') => `<p:nv${tag}><p:cNvPr id="${id}" name="${esc(o.name || `${kind} ${id}`)}"${o.alt ? ` descr="${esc(o.alt)}"` : ''}>${link(o.a)}</p:cNvPr>${inner}<p:nvPr/></p:nv${tag}>`;
      const words = (s: Pick<ShapeObj, 'p' | 'pad' | 'an' | 'nowrap' | 'fill' | 'line'>, plain = false) => {
        s.p?.forEach((p, i) => { if (p.st) reveals.push({ id, st: p.st, p: i }); });
        const [l, t, r, b] = s.pad ?? (plain || !(s.fill || s.line) ? [6, 4, 6, 4] : [12, 8, 12, 8]);
        return `<p:txBody><a:bodyPr wrap="${s.nowrap ? 'none' : 'square'}" lIns="${emu(l * k)}" tIns="${emu(t * k)}" rIns="${emu(r * k)}" bIns="${emu(b * k)}" anchor="${s.an === 'm' ? 'ctr' : s.an === 'b' ? 'b' : 't'}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${s.p?.length ? paras(s.p) : '<a:p><a:endParaRPr lang="en-GB"/></a:p>'}</p:txBody>`;
      };
      const box = (s: ShapeObj, text = false) => `<p:sp>${nv('SpPr', text ? 'Text' : 'Shape', `<p:cNvSpPr${text ? ' txBox="1"' : ''}/>`)}<p:spPr>${xfrm(s)}${s.path ? custom(s.path) : geom(s.geom, s.rad)}${s.grad ? grad(s.grad) : s.fill ? solid(s.fill, s.o) : '<a:noFill/>'}${edge(s.line)}</p:spPr>${words(s)}</p:sp>`;
      switch (o.k) {
        case 'shape': return box(o, !o.fill && !o.line && !o.grad);
        case 'line': return `<p:cxnSp>${nv('CxnSpPr', 'Line', '<p:cNvCxnSpPr/>')}<p:spPr>${xfrm(o)}${geom(o.bend ? 'bentConnector3' : 'line')}${edge({ c: o.c, w: o.t, d: o.d }, 'a:ln', `${o.head ? '<a:headEnd type="triangle"/>' : ''}${o.tail ? '<a:tailEnd type="triangle"/>' : ''}`)}</p:spPr></p:cxnSp>`;
        case 'image': case 'art': case 'missing': {
          const key = o.k === 'image' ? o.src : o.k === 'art' ? 'art:' + o.art : '', name = media.get(key), pic = pictures.get(key);
          if (!name || !pic) return box({ ...(o as Obj), k: 'shape', fill: '#f3f4f6', line: { c: '#6b7280', w: 2, d: 1 }, an: 'm', p: [{ al: 'c', r: [{ t: o.k === 'missing' ? `${o.what}: see the original file` : 'Picture', s: 14, c: '#374151' }] }] } as ShapeObj);
          const crop = o.k === 'image' && o.crop ? `<a:srcRect l="${Math.round(o.crop[0] * 100000)}" t="${Math.round(o.crop[1] * 100000)}" r="${Math.round(o.crop[2] * 100000)}" b="${Math.round(o.crop[3] * 100000)}"/>` : '';
          // Diagrams keep their shape inside their box.
          const z = o.k === 'art' ? Math.min(o.w / pic.w, o.h / pic.h) : 0;
          const at = z ? { ...o, w: pic.w * z, h: pic.h * z, x: o.x + (o.w - pic.w * z) / 2, y: o.y + (o.h - pic.h * z) / 2 } : o;
          return `<p:pic>${nv('PicPr', 'Picture', '<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>')}<p:blipFill><a:blip r:embed="${rel('image', '../media/' + name)}">${o.o !== undefined ? `<a:alphaModFix amt="${Math.round(o.o * 100000)}"/>` : ''}</a:blip>${crop}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(at)}${o.k === 'image' ? geom(o.geom, o.rad) : geom()}${o.k === 'image' && o.line ? edge(o.line) : ''}</p:spPr></p:pic>`;
        }
        case 'code': return box({ ...(o as unknown as ShapeObj), k: 'shape', geom: 'roundRect', rad: 0.03, fill: o.dark ? '#101826' : '#f4f6fa', line: { c: o.dark ? '#101826' : '#ccd5e2', w: 1 }, pad: [20, 16, 20, 16], p: o.code.split('\n').map((t) => ({ lh: 1.15, r: [{ t, s: o.s, f: 'Consolas', c: o.dark ? '#e8eef8' : '#16202e' }] })) });
        case 'math': return box({ ...(o as unknown as ShapeObj), k: 'shape', an: 'm', p: [{ al: 'c', r: [{ t: o.m, s: o.s, f: 'Cambria Math', c: o.c }] }] }, true);
        case 'table': return table(o, id);
      }
    };
    const over: Obj[] = []; // answers in a table's cells, which PowerPoint cannot reveal one by one
    const table = (o: TableObj, id: number) => {
      const master = (r: number, q: number) => { for (let y = r; y >= 0; y--) for (let x = q; x >= 0; x--) { const m = o.cells[y][x]; if (!m.off && y + (m.rs ?? 1) > r && x + (m.cs ?? 1) > q) return { y, x }; } return { y: r, x: q }; };
      const X = o.cols.reduce((a, w) => [...a, a[a.length - 1] + w], [o.x]), Y = o.rows.reduce((a, h) => [...a, a[a.length - 1] + h], [o.y]);
      const side = (l: Edge | 0 | undefined) => ['L', 'R', 'T', 'B'].map((s) => edge(l === undefined ? { c: '@line', w: 1 } : l, 'a:ln' + s)).join('');
      return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${esc(o.name || 'Table ' + id)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${xfrm(o, 'p:xfrm')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/><a:tblGrid>${o.cols.map((w) => `<a:gridCol w="${emu(w * k)}"/>`).join('')}</a:tblGrid>${o.cells.map((row, r) => `<a:tr h="${emu(o.rows[r] * k)}">${row.map((cell, q) => {
        const m = cell.off ? master(r, q) : undefined;
        const [l, t, rr, b] = cell.pad ?? [10, 5, 10, 5];
        let p = cell.p;
        if (cell.st && !cell.off) {
          over.push({ id: 'x', k: 'shape', x: X[q], y: Y[r], w: X[q + (cell.cs ?? 1)] - X[q], h: Y[r + (cell.rs ?? 1)] - Y[r], p: cell.p, an: cell.an === 't' ? undefined : cell.an, pad: [l, t, rr, b], st: cell.st });
          p = [{ ...(p[0] ?? {}), r: [{ ...(p[0]?.r[0] ?? {}), t: '' }] }];
        }
        return `<a:tc${cell.cs ? ` gridSpan="${cell.cs}"` : ''}${cell.rs ? ` rowSpan="${cell.rs}"` : ''}${m && m.x < q ? ' hMerge="1"' : ''}${m && m.y < r ? ' vMerge="1"' : ''}><a:txBody><a:bodyPr/><a:lstStyle/>${p.length && !cell.off ? paras(p) : '<a:p><a:endParaRPr lang="en-GB"/></a:p>'}</a:txBody><a:tcPr marL="${emu(l * k)}" marR="${emu(rr * k)}" marT="${emu(t * k)}" marB="${emu(b * k)}" anchor="${cell.an === 'm' ? 'ctr' : cell.an === 'b' ? 'b' : 't'}">${side(cell.line)}${cell.fill ? solid(cell.fill) : '<a:noFill/>'}</a:tcPr></a:tc>`;
      }).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
    };
    // Objects grouped together stay grouped when they lie next to each other.
    let shapes = '';
    for (let i = 0; i < c.o.length; i++) {
      const g = c.o[i].g;
      let j = i;
      while (g && c.o[j + 1]?.g === g) j += 1;
      const set = c.o.slice(i, j + 1);
      if (j > i && !set.some((o) => o.st || o.rot) && c.o.filter((o) => o.g === g).length === set.length) {
        const id = ++next, b = boxOf(set), at = `<a:off x="${emu(ox + b.x * k)}" y="${emu(oy + b.y * k)}"/><a:ext cx="${emu(b.w * k)}" cy="${emu(b.h * k)}"/>`;
        shapes += `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="Group ${id}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm>${at}${at.replace('a:off', 'a:chOff').replace('a:ext', 'a:chExt')}</a:xfrm></p:grpSpPr>${set.map(one).join('')}</p:grpSp>`;
        i = j;
      } else shapes += one(c.o[i]);
    }
    shapes += over.map(one).join('');
    if (!c.bare) {
      const small = (t: string, x: number, y: number, w: number, al?: 'r'): Obj => ({ id: '', k: 'shape', x, y, w, h: 30, p: [{ al, r: [{ t, s: 13, c: '@soft' }] }], pad: [0, 0, 0, 0] });
      if (design.header) shapes += one(small(design.header, 48, 12, 900));
      if (design.footer) shapes += one(small(design.footer, 48, 684, 900));
      if (design.num) shapes += one(small('‹#›', 1112, 684, 120, 'r'));
      const logo = design.logo && pictures.get(design.logo);
      if (logo) { const h = 52, w = Math.min(220, (logo.w / logo.h) * h); shapes += one({ id: '', k: 'image', src: design.logo!, x: 1248 - w, y: 18, w, h: (logo.h / logo.w) * w }); }
    }
    const back = c.bg.img && media.has(c.bg.img) ? `<a:blipFill><a:blip r:embed="${rel('image', '../media/' + media.get(c.bg.img))}"/><a:stretch><a:fillRect l="${Math.round((ox / W) * 100000)}" r="${Math.round((ox / W) * 100000)}" t="${Math.round((oy / H) * 100000)}" b="${Math.round((oy / H) * 100000)}"/></a:stretch></a:blipFill>` : c.bg.grad ? grad(c.bg.grad) : solid(c.bg.c ?? '@bg');
    put(`ppt/slides/slide${n + 1}.xml`, `<p:sld ${NS}${page.hidden ? ' show="0"' : ''}><p:cSld><p:bg><p:bgPr>${back}<a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${timing(reveals)}</p:sld>`);
    put(`ppt/slides/_rels/slide${n + 1}.xml.rels`, `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
    put(`ppt/notesSlides/notesSlide${n + 1}.xml`, `<p:notes ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${page.notes.split('\n').map((t) => `<a:p>${t ? `<a:r><a:rPr lang="en-GB"/><a:t>${esc(t)}</a:t></a:r>` : ''}</a:p>`).join('')}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`);
    put(`ppt/notesSlides/_rels/notesSlide${n + 1}.xml.rels`, `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}notesMaster" Target="../notesMasters/notesMaster1.xml"/><Relationship Id="rId2" Type="${REL}slide" Target="../slides/slide${n + 1}.xml"/></Relationships>`);
    return n + 1;
  });

  // ------------------------------------------------ the parts every deck needs
  const t = (k: keyof typeof theme.c) => colour('@' + k).slice(0, 6);
  const themeXml = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="ITCraft Lab"><a:themeElements><a:clrScheme name="Lesson"><a:dk1><a:srgbClr val="${t('text')}"/></a:dk1><a:lt1><a:srgbClr val="${t('bg')}"/></a:lt1><a:dk2><a:srgbClr val="${t('soft')}"/></a:dk2><a:lt2><a:srgbClr val="${t('panel')}"/></a:lt2><a:accent1><a:srgbClr val="${t('accent')}"/></a:accent1><a:accent2><a:srgbClr val="${t('accent2')}"/></a:accent2><a:accent3><a:srgbClr val="${t('good')}"/></a:accent3><a:accent4><a:srgbClr val="7C3AED"/></a:accent4><a:accent5><a:srgbClr val="0E7490"/></a:accent5><a:accent6><a:srgbClr val="F5B301"/></a:accent6><a:hlink><a:srgbClr val="${t('accent')}"/></a:hlink><a:folHlink><a:srgbClr val="${t('soft')}"/></a:folHlink></a:clrScheme><a:fontScheme name="Lesson"><a:majorFont><a:latin typeface="${face('@head')}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${face('@body')}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const tree = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree>';
  const map = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
  const bg = '<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>';
  const relsOf = (...list: [string, string][]) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type.includes('/') ? type : REL + type}" Target="${target}"/>`).join('')}</Relationships>`;
  put('ppt/theme/theme1.xml', themeXml); put('ppt/theme/theme2.xml', themeXml);
  put('ppt/slideMasters/slideMaster1.xml', `<p:sldMaster ${NS}><p:cSld>${bg}${tree}</p:cSld>${map}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`);
  put('ppt/slideMasters/_rels/slideMaster1.xml.rels', relsOf(['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']));
  put('ppt/slideLayouts/slideLayout1.xml', `<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank">${tree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  put('ppt/slideLayouts/_rels/slideLayout1.xml.rels', relsOf(['slideMaster', '../slideMasters/slideMaster1.xml']));
  put('ppt/notesMasters/notesMaster1.xml', `<p:notesMaster ${NS}><p:cSld>${bg}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-GB"/></a:p></p:txBody></p:sp></p:spTree></p:cSld>${map}<p:notesStyle/></p:notesMaster>`);
  put('ppt/notesMasters/_rels/notesMaster1.xml.rels', relsOf(['theme', '../theme/theme2.xml']));
  put('ppt/presentation.xml', `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((n) => `<p:sldId id="${255 + n}" r:id="rId${n + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(W)}" cy="${emu(H)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  put('ppt/_rels/presentation.xml.rels', relsOf(['slideMaster', 'slideMasters/slideMaster1.xml'], ['notesMaster', 'notesMasters/notesMaster1.xml'], ['theme', 'theme/theme1.xml'], ...slides.map((n): [string, string] => ['slide', `slides/slide${n}.xml`])));
  put('docProps/core.xml', `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title></cp:coreProperties>`);
  put('_rels/.rels', relsOf(['officeDocument', 'ppt/presentation.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml']));
  const part = (name: string, type: string) => `<Override PartName="/${name}" ContentType="application/vnd.openxmlformats-${type}+xml"/>`;
  const pml = 'officedocument.presentationml.';
  put('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${part('ppt/presentation.xml', pml + 'presentation.main')}${part('ppt/slideMasters/slideMaster1.xml', pml + 'slideMaster')}${part('ppt/slideLayouts/slideLayout1.xml', pml + 'slideLayout')}${part('ppt/notesMasters/notesMaster1.xml', pml + 'notesMaster')}${part('ppt/theme/theme1.xml', 'officedocument.theme')}${part('ppt/theme/theme2.xml', 'officedocument.theme')}${slides.map((n) => part(`ppt/slides/slide${n}.xml`, pml + 'slide') + part(`ppt/notesSlides/notesSlide${n}.xml`, pml + 'notesSlide')).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
  // The list of parts comes first in the file, as PowerPoint expects.
  const { '[Content_Types].xml': first, ...rest } = files;
  return zipSync({ '[Content_Types].xml': first, ...rest }, { level: 6 });
}
/** Each click fades in everything that shares its number. */
function timing(list: { id: number; st: number; p?: number }[]): string {
  if (!list.length) return '';
  let id = 2;
  const steps = [...new Set(list.map((x) => x.st))].sort((a, b) => a - b);
  const fade = (x: { id: number; p?: number }, first: boolean) => {
    const tgt = `<p:tgtEl><p:spTgt spid="${x.id}">${x.p !== undefined ? `<p:txEl><p:pRg st="${x.p}" end="${x.p}"/></p:txEl>` : ''}</p:spTgt></p:tgtEl>`;
    return `<p:par><p:cTn id="${++id}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold"${x.p !== undefined ? ' grpId="0"' : ''} nodeType="${first ? 'clickEffect' : 'withEffect'}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:set><p:cBhvr><p:cTn id="${++id}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${tgt}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set><p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${++id}" dur="400"/>${tgt}</p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>`;
  };
  const clicks = steps.map((s) => { const a = ++id, b = ++id; return `<p:par><p:cTn id="${a}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${b}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${list.filter((x) => x.st === s).map((x, i) => fade(x, !i)).join('')}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`; }).join('');
  const parts = [...new Set(list.filter((x) => x.p !== undefined).map((x) => x.id))];
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${clicks}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${parts.length ? `<p:bldLst>${parts.map((x) => `<p:bldP spid="${x}" grpId="0" build="p"/>`).join('')}</p:bldLst>` : ''}</p:timing>`;
}
