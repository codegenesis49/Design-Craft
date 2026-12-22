import { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { Prec, Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { autocompletion } from '@codemirror/autocomplete';
import { sql } from '@codemirror/lang-sql';
import { teachingSqlConfig } from './teachingSql';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

export type EditorInsert = (text: string) => void;
const colors = syntaxHighlighting(
  HighlightStyle.define([
    {
      tag: [tags.keyword, tags.operatorKeyword],
      color: 'var(--sql-keyword)',
      fontWeight: 'bold',
    },
    {
      tag: [tags.name, tags.variableName, tags.propertyName],
      color: 'var(--sql-identifier)',
    },
    { tag: tags.string, color: 'var(--sql-string)' },
    { tag: tags.number, color: 'var(--sql-number)' },
    {
      tag: [tags.operator, tags.compareOperator],
      color: 'var(--sql-operator)',
    },
    { tag: tags.comment, color: 'var(--sql-muted)', fontStyle: 'italic' },
  ]),
);
const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--sql-editor)',
    color: 'var(--sql-text)',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'ui-monospace, monospace',
    lineHeight: '1.65',
  },
  '.cm-content': { caretColor: 'var(--sql-text)', padding: '12px 0' },
  '.cm-gutters': {
    backgroundColor: 'var(--sql-panel)',
    color: 'var(--sql-muted)',
    border: 0,
  },
  '.cm-activeLine, .cm-activeLineGutter': {
    backgroundColor: 'var(--sql-hover)',
  },
  // The selection is drawn behind the text, so the solid active-line colour
  // hid the highlight on the line with the cursor. Drop it while text is selected.
  '&.cm-has-selection .cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-tooltip': {
    backgroundColor: 'var(--sql-panel)',
    color: 'var(--sql-text)',
  },
  '.cm-cursor': { borderLeftColor: 'var(--sql-text)' },
  // Match CodeMirror's own selectors so the theme colour wins over its default
  // pale lilac, which made selected text hard to read in the dark theme.
  '& > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-content ::selection':
    { backgroundColor: 'var(--sql-selection) !important' },
});

type Props = {
  value: string;
  onChange: (text: string) => void;
  onRun: () => void;
  schema: Record<string, string[]>;
  insertRef: { current: EditorInsert | null };
};

export default function QueryEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>();
  const config = useRef(new Compartment());
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    if (!host.current) return;
    const initial = latest.current;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initial.value,
        extensions: [
          basicSetup,
          autocompletion(),
          colors,
          editorTheme,
          placeholder('Write a SELECT query…'),
          config.current.of(sql(teachingSqlConfig(initial.schema))),
          EditorView.contentAttributes.of({ 'aria-label': 'Write your SQL' }),
          EditorView.editorAttributes.compute(
            ['selection'],
            (state): Record<string, string> =>
              state.selection.ranges.some((range) => !range.empty)
                ? { class: 'cm-has-selection' }
                : {},
          ),
          Prec.high(
            keymap.of([
              {
                key: 'Ctrl-Enter',
                run: () => {
                  latest.current.onRun();
                  return true;
                },
              },
              indentWithTab,
            ]),
          ),
          EditorView.updateListener.of((update) => {
            if (update.docChanged)
              latest.current.onChange(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    initial.insertRef.current = (text) => {
      editor.dispatch(editor.state.replaceSelection(text));
      editor.focus();
    };
    return () => {
      initial.insertRef.current = null;
      view.current = undefined;
      editor.destroy();
    };
  }, []);
  useEffect(() => {
    const editor = view.current;
    if (editor && editor.state.doc.toString() !== props.value)
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: props.value },
      });
  }, [props.value]);
  useEffect(() => {
    view.current?.dispatch({
      effects: config.current.reconfigure(sql(teachingSqlConfig(props.schema))),
    });
  }, [props.schema]);
  return <div className="sql-editor-host" ref={host} />;
}
