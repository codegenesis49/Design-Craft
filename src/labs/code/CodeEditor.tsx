import { useEffect, useRef } from 'react';
import { basicSetup, minimalSetup } from 'codemirror';
import { EditorState, Prec, StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, highlightActiveLine, keymap, lineNumbers, type DecorationSet } from '@codemirror/view';
import { indentUnit, HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { tags } from '@lezer/highlight';

const colors = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword], color: 'var(--cc-keyword)', fontWeight: '600' },
    { tag: tags.string, color: 'var(--cc-string)' },
    { tag: [tags.number, tags.bool, tags.null], color: 'var(--cc-number)' },
    { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: 'var(--cc-function)' },
    { tag: tags.comment, color: 'var(--cc-muted)', fontStyle: 'italic' },
  ]),
);
const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--cc-bg)', color: 'var(--cc-text)', fontSize: '14px' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: '1.6' },
  '.cm-gutters': { backgroundColor: 'var(--cc-gutter)', color: 'var(--cc-muted)', border: 0 },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--cc-active)' },
  '.cm-cursor': { borderLeftColor: 'var(--cc-text)' },
  '.cm-run-line': { backgroundColor: 'var(--cc-run)' },
  '.cm-error-line': { backgroundColor: 'var(--cc-error)' },
});

const setMarks = StateEffect.define<{ run: number | null; error: number | null }>();
const marks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects)
      if (e.is(setMarks)) {
        const out = [];
        const doc = tr.state.doc;
        const line = (n: number | null, cls: string) =>
          n && n >= 1 && n <= doc.lines ? [Decoration.line({ class: cls }).range(doc.line(n).from)] : [];
        out.push(...line(e.value.run, 'cm-run-line'), ...line(e.value.error, 'cm-error-line'));
        return Decoration.set(out, true);
      }
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function CodeEditor({
  value,
  onChange,
  label,
  runLine = null,
  errorLine = null,
  readOnly = false,
  complete = true,
  onRun,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  runLine?: number | null;
  errorLine?: number | null;
  readOnly?: boolean;
  /** Exam mode turns off autocompletion. */
  complete?: boolean;
  /** Ctrl + Enter. */
  onRun?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>();
  const latest = useRef(onChange);
  latest.current = onChange;
  const runNow = useRef(onRun);
  runNow.current = onRun;
  useEffect(() => {
    if (!host.current) return;
    const ext: Extension[] = [
      complete ? basicSetup : [minimalSetup, lineNumbers(), readOnly ? [] : highlightActiveLine()],
      python(),
      indentUnit.of('    '),
      colors,
      theme,
      marks,
      keymap.of([indentWithTab]),
      Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => (runNow.current ? (runNow.current(), true) : false) }])),
      EditorView.contentAttributes.of({ 'aria-label': label }),
      EditorState.readOnly.of(readOnly),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) latest.current(u.state.doc.toString());
      }),
    ];
    const editor = new EditorView({ parent: host.current, state: EditorState.create({ doc: value, extensions: ext }) });
    view.current = editor;
    return () => editor.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, complete]);
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);
  useEffect(() => {
    view.current?.dispatch({ effects: setMarks.of({ run: runLine, error: errorLine }) });
  }, [runLine, errorLine, value]);
  return <div className="cc-editor" ref={host} />;
}
