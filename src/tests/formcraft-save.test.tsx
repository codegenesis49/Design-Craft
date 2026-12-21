// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error jsdom ships without type declarations; only used in this test.
import { JSDOM } from 'jsdom';
import { act, render, screen } from '@testing-library/react';
import { MemoryStore } from '../data/dataService';
import { CloudDatabaseSync } from '../data/cloudDatabases';
import { bytesSnapshot, formSync, formsKey, localFormStore, snapshotBytes } from '../data/formStore';
import FormCraftHost from '../components/FormCraftHost';
import { createWorkspace, WorkspaceContext } from '../data/workspace';
import { fakeCloud } from './helpers/fakeCloud';

const snapshot = (label: string) => ({ format: 'formcraft', version: 1, fields: [{ id: 'txt_1', label }], device: {}, savedRecords: [], idCounters: { txt: 1 }, testRows: [] });

function studio() {
  const html = readFileSync('public/formcraft/index.html', 'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true });
  const parent = new JSDOM('').window;
  const sent: any[] = [];
  parent.postMessage = ((data: unknown) => { sent.push(data); }) as any;
  Object.defineProperty(dom.window, 'parent', { value: parent });
  // Expose the studio's top-level bindings to the test (same evaluation, so the real code runs).
  dom.window.eval(readFileSync('public/formcraft/script.js', 'utf8') + '\nwindow.__fc = { state, createField, renderFieldList, formSnapshot };');
  return { dom, parent, sent };
}

describe('FormCraft save/load bridge', () => {
  afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

  it('reports changes and restores a saved form inside the studio', async () => {
    const { dom, parent, sent } = studio();
    expect(sent[0]).toEqual({ type: 'formcraft:ready' });
    const w = dom.window as any;
    const fc = w.__fc;
    fc.state.fields.push(fc.createField('text'));
    fc.renderFieldList();
    await new Promise(r => setTimeout(r, 1700));
    const changed = sent.find(m => m.type === 'formcraft:changed');
    expect(changed.snapshot.fields).toHaveLength(1);
    const saved = JSON.parse(JSON.stringify(changed.snapshot));
    saved.fields[0].label = 'First name';
    saved.testRows = [['TC01', 'First name', 'Sam', 'Accepted', 'Accepted', 'Pass']];
    w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'formcraft:load', snapshot: saved }, source: parent }));
    expect(fc.state.fields[0].label).toBe('First name');
    expect(fc.formSnapshot().testRows).toEqual([['TC01', 'First name', 'Sam', 'Accepted', 'Accepted', 'Pass']]);
    expect(dom.window.document.getElementById('fieldList')?.textContent ?? dom.window.document.body.textContent).toContain('First name');
    // Messages from anything other than the hosting page are ignored.
    w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'formcraft:load', snapshot: null }, source: null }));
    expect(fc.state.fields.length).toBe(1);
    dom.window.close();
  });

  it('saves studio snapshots on this browser for guests and reloads them', async () => {
    const workspace = createWorkspace();
    const view = render(<WorkspaceContext.Provider value={workspace}><FormCraftHost /></WorkspaceContext.Provider>);
    const frame = screen.getByTitle('FormCraft Studio') as HTMLIFrameElement;
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');
    await act(async () => {});
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'formcraft:ready' }, source: frame.contentWindow }));
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'formcraft:changed', snapshot: snapshot('Email') }, source: frame.contentWindow }));
    });
    await act(async () => {});
    expect(JSON.parse(localStorage.getItem(formsKey)!).items['My form'].json).toContain('Email');
    view.unmount();

    render(<WorkspaceContext.Provider value={workspace}><FormCraftHost /></WorkspaceContext.Provider>);
    const again = screen.getByTitle('FormCraft Studio') as HTMLIFrameElement;
    const load = vi.spyOn(again.contentWindow!, 'postMessage');
    await act(async () => {});
    await act(async () => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'formcraft:ready' }, source: again.contentWindow })); });
    expect(load).toHaveBeenCalledWith({ type: 'formcraft:load', snapshot: snapshot('Email') }, '*');
    expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'formcraft:changed' }), '*');
  });

  it('stores forms in the account as JSON and resumes them on another device', async () => {
    const cloud = fakeCloud();
    const device = () => new CloudDatabaseSync(cloud.api, localFormStore(new MemoryStore()), new MemoryStore(), 0, formSync);
    const a = device(), b = device();
    await a.saveProject('Registration form', snapshotBytes(snapshot('Postcode')));
    expect(await a.flush()).toBe(true);
    expect([...cloud.artifacts.values()][0]).toMatchObject({ lab: 'formcraft', kind: 'form', data: snapshot('Postcode') });
    const items = await b.listProjects();
    expect(bytesSnapshot(items[0].bytes)).toEqual(snapshot('Postcode'));
  });
});
