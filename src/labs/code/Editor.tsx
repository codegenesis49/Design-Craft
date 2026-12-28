// The Python Editor: many saved programs, examples to start from, and .py
// files in and out. Everything stays in this browser.
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Download, FilePlus2, FolderOpen, Trash2 } from 'lucide-react';
import { LabShell } from '../shell';
import { useArtefact } from '../core/store';
import { PythonIDE } from './PythonIDE';
import { EXAMPLES } from './examples';
import { addProgram, fileName, removeProgram, type Programs } from './programs';
import { ACCENT, CODE_NAV } from './nav';
import './codecraft.css';

const FIRST = 'name = input("What is your name? ")\nfor i in range(3):\n    print("Hello", name, i + 1)\n';
const TOO_BIG = 100_000;

export function EditorPage() {
  // The single program saved by the earlier version of the editor is kept.
  const [old] = useArtefact<string>('code.console', () => FIRST);
  const [programs, setPrograms] = useArtefact<Programs>('code.programs', () => ({ open: '1', list: [{ id: '1', name: 'My first program', code: old }] }));
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const { state, pathname } = useLocation();
  const navigate = useNavigate();
  const current = programs.list.find((p) => p.id === programs.open) ?? programs.list[0];
  const change = (patch: Partial<typeof current>) => setPrograms((all) => ({ ...all, list: all.list.map((p) => (p.id === current.id ? { ...p, ...patch } : p)) }));
  const add = (name: string, code: string) => {
    setPrograms((all) => addProgram(all, name, code));
    setDeleting(false);
    setProblem('');
  };
  // Another page can open code here, such as an algorithm.
  const taken = useRef<unknown>(null);
  useEffect(() => {
    if (!state?.code || taken.current === state) return;
    taken.current = state;
    add(state.name, state.code);
    navigate(pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const openFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > TOO_BIG) return setProblem('That file is too big. Choose a Python file.');
    const text = await f.text();
    if (text.includes('\0')) return setProblem('That is not a Python file.');
    add(f.name.replace(/\.(py|txt)$/i, ''), text.replace(/\r\n?/g, '\n'));
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([current.code], { type: 'text/x-python' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName(current.name);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <LabShell title="CodeCraft" subtitle="Python Editor" accent={ACCENT} back="/codecraft" nav={CODE_NAV}>
      <h1 className="cx-sr">Python Editor</h1>
      <div className="cx-files">
        <label>
          Program
          <select value={current.id} onChange={(e) => { setPrograms({ ...programs, open: e.target.value }); setDeleting(false); }}>
            {programs.list.map((p) => (
              <option key={p.id} value={p.id}>{p.name || 'Untitled'}</option>
            ))}
          </select>
        </label>
        <label>
          Name
          <input value={current.name} maxLength={40} onChange={(e) => change({ name: e.target.value })} />
        </label>
        <button type="button" className="cx-btn ghost" onClick={() => add('New program', '')}>
          <FilePlus2 size={16} /> New
        </button>
        <label>
          Example
          <select value="" onChange={(e) => { const x = EXAMPLES[+e.target.value]; if (e.target.value && x) add(x.name, x.code); }}>
            <option value="">Choose…</option>
            {EXAMPLES.map((x, i) => (
              <option key={x.name} value={i}>{x.name}</option>
            ))}
          </select>
        </label>
        <button type="button" className="cx-btn ghost" onClick={() => file.current?.click()}>
          <FolderOpen size={16} /> Open file
        </button>
        <input ref={file} type="file" accept=".py,.txt,text/x-python,text/plain" hidden aria-label="Open a Python file" onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" className="cx-btn ghost" onClick={download}>
          <Download size={16} /> Download
        </button>
        {deleting ? (
          <span className="cx-confirm">
            Delete “{current.name || 'Untitled'}”?
            <button type="button" className="cx-btn danger" onClick={() => { setPrograms(removeProgram(programs, current.id)); setDeleting(false); }}>
              Yes, delete
            </button>
            <button type="button" className="cx-btn ghost" onClick={() => setDeleting(false)}>No</button>
          </span>
        ) : (
          <button type="button" className="cx-btn ghost" onClick={() => setDeleting(true)}>
            <Trash2 size={16} /> Delete
          </button>
        )}
      </div>
      {problem && <p className="cx-files-problem" role="alert">{problem}</p>}
      <PythonIDE key={current.id} code={current.code} onChange={(code) => change({ code })} title={current.name || 'Untitled'} />
      <p className="cx-foot">Your programs are saved in this browser. Download any you want to keep or hand in. Press Ctrl + Enter to run.</p>
    </LabShell>
  );
}
