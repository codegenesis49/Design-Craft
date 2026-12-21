// Runs the real CodeCraft harness in Node Pyodide and marks the traces.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { TRAFFIC_SEQUENCE, TRAFFIC_SENSOR, SEQUENCE_TESTS, SENSOR_TESTS, type CodeArtefact, type CodeTest } from '../labs/code/traffic';
import type { PyResult } from '../labs/code/runtime';

let run: (code: string, cfg: string) => string;
beforeAll(async () => {
  const { loadPyodide } = await import(path.resolve('node_modules/pyodide/pyodide.mjs'));
  const py = await loadPyodide({ indexURL: path.resolve('node_modules/pyodide') + '/' });
  py.runPython(fs.readFileSync('src/labs/code/harness.py', 'utf8'));
  run = py.globals.get('_run');
}, 60000);

const exec = (code: string, tests: CodeTest[]): CodeArtefact => ({
  code,
  ranCode: code,
  runs: Object.fromEntries(tests.map((t) => [t.id, JSON.parse(run(code, JSON.stringify(t.cfg))) as PyResult])),
});

const cycle = (indent: string) =>
  ['lights.show("red")', 'wait(5)', 'lights.show("red+amber")', 'wait(2)', 'lights.show("green")', 'wait(5)', 'lights.show("amber")', 'wait(3)']
    .map((l) => indent + l)
    .join('\n');

describe('CodeCraft: control the traffic', () => {
  it('gives full marks to a looped UK sequence', () => {
    const code = `from junction import lights, wait\nfor i in range(3):\n${cycle('    ')}\nlights.show("red")\n`;
    const r = TRAFFIC_SEQUENCE.mark(exec(code, SEQUENCE_TESTS));
    expect(r.criteria.filter((c) => !c.met)).toEqual([]);
    expect(r.score).toBe(6);
  });

  it('marks the starter: right order, but no loop or repeats', () => {
    const a = TRAFFIC_SEQUENCE.initial();
    const r = TRAFFIC_SEQUENCE.mark(exec(a.code, SEQUENCE_TESTS));
    const failed = r.criteria.filter((c) => !c.met).map((c) => c.id);
    expect(failed).toEqual(['repeat', 'loop']);
  });

  it('explains a skipped amber', () => {
    const code = 'from junction import lights, wait\nlights.show("green")\nwait(5)\nlights.show("red")\nwait(5)\n';
    const r = TRAFFIC_SEQUENCE.mark(exec(code, SEQUENCE_TESTS));
    const order = r.criteria.find((c) => c.id === 'order')!;
    expect(order.feedback).toContain('from green to red');
    expect(order.misconception).toBe('sequence-order');
  });

  it('detects conflicting lights from individual on/off calls', () => {
    const code = 'from junction import red, green, wait\nred.on()\nwait(5)\ngreen.on()\nwait(5)\n';
    const r = TRAFFIC_SEQUENCE.mark(exec(code, SEQUENCE_TESTS));
    expect(r.criteria.find((c) => c.id === 'safe')!.met).toBe(false);
  });

  it('refuses stale results', () => {
    const a = exec(TRAFFIC_SEQUENCE.initial().code, SEQUENCE_TESTS);
    const r = TRAFFIC_SEQUENCE.mark({ ...a, code: a.code + '\n# edited' });
    expect(r.score).toBe(0);
    expect(r.criteria[0].feedback).toContain('Run the tests');
  });

  it('stops endless loops and blocks the browser bridge', () => {
    expect(JSON.parse(run('while True:\n    pass\n', '{"maxLines": 2000}')).stopped).toContain('never ends');
    expect(JSON.parse(run('import pyodide\n', '{}')).error.type).toBe('ImportError');
    expect(JSON.parse(run('from js import fetch\n', '{}')).error.type).toBe('ImportError');
  });
});

describe('CodeCraft: sensor junction', () => {
  it('passes a correct sensor program on both test scenarios', () => {
    const code = `from junction import lights, wait, car_waiting\nlights.show("red")\nwhile True:\n    if car_waiting():\n        lights.show("red+amber")\n        wait(2)\n        lights.show("green")\n        wait(5)\n        lights.show("amber")\n        wait(3)\n        lights.show("red")\n    wait(1)\n`;
    const r = TRAFFIC_SENSOR.mark(exec(code, SENSOR_TESTS));
    expect(r.criteria.filter((c) => !c.met)).toEqual([]);
  });

  it('fails a program that ignores the sensor', () => {
    const code = `from junction import lights, wait\nwhile True:\n${cycle('    ')}\n`;
    const r = TRAFFIC_SENSOR.mark(exec(code, SENSOR_TESTS));
    const quiet = r.criteria.find((c) => c.id === 'quiet')!;
    expect(quiet.met).toBe(false);
    expect(quiet.misconception).toBe('ignores-sensor');
  });
});
