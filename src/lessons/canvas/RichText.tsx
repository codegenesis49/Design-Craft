// Typing on a slide. The browser handles the typing; this reads the result
// back into the slide's own text, so nothing pasted or typed can add markup.
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type Ref } from 'react';
import { labels, lengthOf, lookAt, repara, restyle, tidy, type Design, type Para, type Run } from './doc';
import { bulletStyle, paraStyle, runStyle } from './SlideView';

const styled = <E extends HTMLElement>(el: E, css: CSSProperties) => {
  for (const [k, v] of Object.entries(css)) if (v !== undefined) { if (k.startsWith('--')) el.style.setProperty(k, String(v)); else (el.style as unknown as Record<string, string>)[k] = String(v); }
  return el;
};
function draw(root: HTMLElement, list: Para[], d?: Design) {
  const marks = labels(list.map((p) => (p.r.some((r) => r.t) ? p : { ...p, r: [{ t: ' ' }] })));
  root.replaceChildren(...list.map((p, i) => {
    const div = styled(document.createElement('div'), { ...paraStyle(p, d), ...(p.bu ? bulletStyle(p, d) : {}) });
    div.className = 'sv-p';
    if (p.bu) div.dataset.bu = marks[i];
    div.dataset.p = JSON.stringify({ ...p, r: undefined });
    for (const r of p.r) {
      const s = styled(document.createElement('span'), runStyle(r, d));
      s.dataset.r = JSON.stringify({ ...r, t: undefined });
      if (r.t) s.textContent = r.t; else s.append(document.createElement('br'));
      div.append(s);
    }
    return div;
  }));
}
function read(root: HTMLElement, last: Para): Para[] {
  const out: Para[] = [];
  let look: Omit<Run, 't'> = { ...last.r[0] };
  const start = (el?: HTMLElement) => { const p: Para = { ...(el?.dataset?.p ? JSON.parse(el.dataset.p) : out[out.length - 1] ?? last), r: [] }; out.push(p); return p; };
  for (const node of [...root.childNodes]) {
    const p = node instanceof HTMLElement && /^(DIV|P)$/.test(node.tagName) ? start(node) : out[out.length - 1] ?? start();
    const walk = (n: Node) => {
      if (n instanceof HTMLElement && n.dataset.r) { const { t: _, ...r } = JSON.parse(n.dataset.r) as Run; look = r; }
      if (n.nodeType === 3) { if (n.textContent) p.r.push({ ...look, t: n.textContent.replace(/\u00a0/g, ' ').replace(/\n/g, ' ') }); } else n.childNodes.forEach(walk);
    };
    walk(node);
    if (!p.r.length) p.r.push({ ...look, t: '' });
  }
  return tidy(out.length ? out : [{ ...last, r: [{ ...look, t: '' }] }]);
}
const inside = (root: HTMLElement, node: Node, offset: number): number => {
  let n = 0;
  for (const p of [...root.childNodes]) {
    if (p === node || p.contains(node)) {
      const r = document.createRange();
      r.selectNodeContents(p);
      try { r.setEnd(node, offset); } catch { return n; }
      return n + r.toString().length;
    }
    n += (p.textContent ?? '').length + 1;
  }
  return node === root ? [...root.childNodes].slice(0, offset).reduce((s, p) => s + (p.textContent ?? '').length + 1, 0) : n;
};
function find(root: HTMLElement, at: number): [Node, number] {
  let n = at;
  for (const p of [...root.childNodes]) {
    const len = (p.textContent ?? '').length;
    if (n <= len) {
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let t = walk.nextNode(); t; t = walk.nextNode()) { const l = t.textContent!.length; if (n <= l) return [t, n]; n -= l; }
      return [p.firstChild ?? p, 0];
    }
    n -= len + 1;
  }
  return [root, root.childNodes.length];
}

export type TextApi = {
  /** Changes the look of the chosen words, or of everything if none are chosen. */
  look: (change: Record<string, unknown>) => void;
  para: (change: Record<string, unknown>) => void;
  now: () => { run: Run; para: Para };
  insert: (text: string) => void;
};
export function RichText({ value, design, onChange, onDone, onPick, api, style }: {
  value: Para[]; design?: Design; onChange: (p: Para[]) => void; onDone: () => void; onPick?: () => void; api: Ref<TextApi>; style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef(value);
  const chosen = useRef<[number, number]>([0, lengthOf(value)]);
  const looks = useRef(design);
  looks.current = design;
  const put = (list: Para[], a: number, b: number) => {
    const root = box.current!;
    draw(root, list, looks.current);
    now.current = list;
    root.focus({ preventScroll: true });
    const s = window.getSelection()!;
    const [n1, o1] = find(root, a), [n2, o2] = find(root, b);
    s.setBaseAndExtent(n1, o1, n2, o2);
    chosen.current = [a, b];
    onChange(list);
  };
  const remember = () => {
    const s = window.getSelection(), root = box.current;
    if (!s?.rangeCount || !root || !root.contains(s.anchorNode)) return;
    const a = inside(root, s.anchorNode!, s.anchorOffset), b = inside(root, s.focusNode!, s.focusOffset);
    chosen.current = [Math.min(a, b), Math.max(a, b)];
    onPick?.();
  };
  useLayoutEffect(() => {
    const root = box.current!;
    draw(root, value, design);
    root.focus({ preventScroll: true });
    const s = window.getSelection();
    s?.selectAllChildren(root);
    chosen.current = [0, lengthOf(value)];
    // Drawn once. After this the box belongs to the person typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { document.addEventListener('selectionchange', remember); return () => document.removeEventListener('selectionchange', remember); });
  useImperativeHandle(api, () => ({
    look: (change) => {
      const [a, b] = chosen.current;
      const all = a === b;
      put(restyle(now.current, all ? 0 : a, all ? lengthOf(now.current) : b, change), a, b);
    },
    para: (change) => { const [a, b] = chosen.current; put(repara(now.current, a, b, change), a, b); },
    now: () => {
      const [a] = chosen.current;
      let n = 0;
      const p = now.current.find((x) => { const len = x.r.reduce((s, r) => s + r.t.length, 0); if (a <= n + len) return true; n += len + 1; return false; }) ?? now.current[0];
      return { run: lookAt(now.current, a), para: p };
    },
    insert: (text) => { box.current?.focus(); document.execCommand('insertText', false, text); },
  }));
  return (
    <div ref={box} className="sv-text sv-typing" style={style} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Text on the slide" spellCheck
      onInput={() => {
        const list = read(box.current!, now.current[0]);
        now.current = list;
        // Bullets on new lines need their own number.
        const marks = labels(list.map((p) => (p.r.some((r) => r.t) ? p : { ...p, r: [{ t: ' ' }] })));
        [...box.current!.children].forEach((el, i) => { if (list[i]?.bu) (el as HTMLElement).dataset.bu = marks[i]; else delete (el as HTMLElement).dataset.bu; });
        onChange(list);
      }}
      onPaste={(e) => { e.preventDefault(); e.stopPropagation(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
      onCopy={(e) => e.stopPropagation()} onCut={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
        if (e.key === 'Escape') { e.preventDefault(); onDone(); }
        else if (mod && 'biu'.includes(k)) {
          e.preventDefault();
          const [a, b] = chosen.current;
          const on = lookAt(now.current, a)[k as 'b'];
          put(restyle(now.current, a === b ? 0 : a, a === b ? lengthOf(now.current) : b, { [k]: on ? undefined : 1 }), a, b);
        } else if (e.key === 'Tab') {
          e.preventDefault();
          const [a, b] = chosen.current;
          const p = lookAt(now.current, a) && now.current;
          put(p.map((x, i) => { const start = p.slice(0, i).reduce((s, y) => s + y.r.reduce((n, r) => n + r.t.length, 0) + 1, 0), end = start + x.r.reduce((n, r) => n + r.t.length, 0); return end < a || start > b ? x : { ...x, in: Math.max(0, Math.min(240, (x.in ?? (x.bu ? 28 : 0)) + (e.shiftKey ? -28 : 28))) || undefined }; }), a, b);
        }
      }}
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} />
  );
}
