import { describe, expect, it } from 'vitest';
import { equivalent, evalAst, format, fromCircuit, parse, spanAt, tableOf, toCircuit, toText, variables, type Ast } from '../labs/logic/expr';
import { canConnect, circuitTable, connect, levels, validate } from '../labs/logic/analyse';
import { COMPONENTS, evaluate, type Circuit } from '../labs/logic/model';
import { port, routeAll } from '../labs/logic/routing';
import { BEAM, DOORWAY, greenhouse, shop, street } from '../labs/logic/environments';
import { readDevice, sensorByType } from '../labs/core/devices';

const ast = (s: string): Ast => {
  const p = parse(s);
  if (!p.ok) throw new Error(p.error);
  return p.ast;
};

describe('Boolean expression parser', () => {
  it('parses GCSE words with the right precedence', () => {
    const a = ast('A AND B OR C');
    // AND binds tighter than OR
    expect(toText(a)).toBe('(A AND B) OR C');
    expect(evalAst(a, { A: false, B: false, C: true })).toBe(true);
    expect(evalAst(ast('A AND (B OR C)'), { A: false, B: false, C: true })).toBe(false);
  });

  it('accepts mathematical notation and lower case', () => {
    expect(equivalent(ast('A · B + ¬C'), ast('(A AND B) OR NOT C'))).toBe(true);
    expect(equivalent(ast('a and not b'), ast('A AND NOT B'))).toBe(false); // different variable names
    expect(toText(ast('a and not b'))).toBe('a AND NOT b');
    expect(format(ast('NOT (A OR B)'), 'math').text).toBe('¬(A + B)');
  });

  it('reports errors with a position instead of throwing', () => {
    const r = parse('A AND (B OR C');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/bracket/);
    const s = parse('A ANDD B');
    expect(s.ok).toBe(false);
    const t = parse('A = B');
    expect(t.ok).toBe(false);
    if (!t.ok) expect(t.at).toBe(2);
    expect(parse('').ok).toBe(false);
    expect(parse('AND B').ok).toBe(false);
  });

  it('never evaluates JavaScript', () => {
    expect(parse('alert(1)').ok).toBe(false);
    expect(parse('constructor').ok).toBe(true); // just a variable name
    expect(evalAst(ast('constructor'), {})).toBe(false);
    expect(parse('A; process.exit()').ok).toBe(false);
  });

  it('finds the sub-expression under a selection', () => {
    const f = format(ast('A AND (B OR C)'));
    const at = f.text.indexOf('B OR C');
    const s = spanAt(f.spans, at, at + 6)!;
    expect(toText(s.node)).toBe('B OR C');
  });

  it('builds truth tables with intermediate columns', () => {
    const t = tableOf(ast('(A AND B) OR C'));
    expect(t.columns).toEqual(['A AND B']);
    expect(t.rows.map((r) => (r.out ? 1 : 0)).join('')).toBe('01010111');
  });

  it('accepts equivalent expressions (De Morgan)', () => {
    expect(equivalent(ast('NOT (A AND B)'), ast('NOT A OR NOT B'))).toBe(true);
    expect(equivalent(ast('NOT (A OR B)'), ast('NOT A OR NOT B'))).toBe(false);
    expect(equivalent(ast('A XOR B'), ast('(A OR B) AND NOT (A AND B)'))).toBe(true);
  });

  it('converts expression to circuit and back', () => {
    const a = ast('A AND (B OR C)');
    const { circuit, output, refs } = toCircuit(a);
    const back = fromCircuit(circuit, output, (n) => String(n.props?.var))!;
    expect(equivalent(back, a)).toBe(true);
    // Shared variables use one input component with branching wires.
    const shared = toCircuit(ast('(A AND B) OR (A AND C)'));
    expect(shared.circuit.nodes.filter((n) => n.type === 'switch')).toHaveLength(3);
    expect(shared.circuit.wires.filter((w) => w.from.node === 'in_A')).toHaveLength(2);
    // Every sub-expression maps to a circuit node for highlighting.
    const or = (a as Extract<Ast, { kind: 'bin' }>).right;
    expect(circuit.nodes.find((n) => n.id === refs.get(or))?.type).toBe('or');
    expect(variables(a)).toEqual(['A', 'B', 'C']);
  });
});

const n = (id: string, type: string, props?: Record<string, string | number | boolean>) => ({ id, type, x: 0, y: 0, props });
const w = (id: string, a: string, b: string, port = 'in') => ({ id, from: { node: a, port: 'out' }, to: { node: b, port } });

describe('Circuit analysis', () => {
  const c: Circuit = {
    nodes: [n('a', 'switch', { var: 'A' }), n('b', 'switch', { var: 'B' }), n('g', 'and'), n('h', 'not'), n('l', 'lamp')],
    wires: [w('1', 'a', 'g', 'a'), w('2', 'b', 'g', 'b'), w('3', 'g', 'h', 'a'), w('4', 'h', 'l')],
  };

  it('evaluates every gate type', () => {
    const t = (type: string) => [[0, 0], [0, 1], [1, 0], [1, 1]].map(([x, y]) => (COMPONENTS[type].evaluate({ a: !!x, b: !!y }, { props: {}, env: {} }).out ? 1 : 0)).join('');
    expect(t('and')).toBe('0001');
    expect(t('or')).toBe('0111');
    expect(t('nand')).toBe('1110');
    expect(t('nor')).toBe('1000');
    expect(t('xor')).toBe('0110');
    expect(t('xnor')).toBe('1001');
  });

  it('prevents feedback loops and invalid wires', () => {
    expect(canConnect(c, { node: 'h', port: 'out' }, { node: 'g', port: 'a' })).toMatchObject({ ok: false });
    expect(canConnect(c, { node: 'g', port: 'out' }, { node: 'g', port: 'a' })).toMatchObject({ ok: false });
    expect(canConnect(c, { node: 'l', port: 'out' }, { node: 'g', port: 'a' })).toMatchObject({ ok: false });
    expect(canConnect(c, { node: 'a', port: 'out' }, { node: 'h', port: 'a' })).toEqual({ ok: true });
  });

  it('detects loops in imported data without hanging', () => {
    // Three NOT gates in a ring oscillate for ever.
    const loop: Circuit = { nodes: [n('x', 'not'), n('y', 'not'), n('z', 'not')], wires: [w('1', 'x', 'y', 'a'), w('2', 'y', 'z', 'a'), w('3', 'z', 'x', 'a')] };
    const issues = validate(loop);
    expect(issues.some((i) => i.code === 'loop')).toBe(true);
    const r = evaluate(loop, {});
    expect(r.stable).toBe(false);
  });

  it('flags unconnected gate inputs and outputs', () => {
    const open: Circuit = { nodes: [n('g', 'and'), n('l', 'lamp')], wires: [] };
    const codes = validate(open).map((i) => i.code);
    expect(codes).toContain('unconnected-input');
    expect(codes).toContain('no-output-driver');
  });

  it('lets one output feed several inputs', () => {
    const fan = connect(connect(c, { node: 'a', port: 'out' }, { node: 'h', port: 'a' }, 'x'), { node: 'a', port: 'out' }, { node: 'g', port: 'b' }, 'y');
    expect(fan.wires.filter((x) => x.from.node === 'a')).toHaveLength(3);
    // Replacing a driver keeps one wire per input
    expect(fan.wires.filter((x) => x.to.node === 'g' && x.to.port === 'b')).toHaveLength(1);
  });

  it('computes propagation levels independently of animation', () => {
    const l = levels(c);
    expect(l.of.get('a')).toBe(0);
    expect(l.of.get('g')).toBe(1);
    expect(l.of.get('l')).toBe(3);
    const t = circuitTable(c, ['A', 'B']);
    expect(t.gates.map((g) => g.node)).toEqual(['g', 'h']);
    expect(t.rows.map((r) => r.gates.map(Number).join('')).join(' ')).toBe('01 01 01 10');
  });
});

describe('Wire routing', () => {
  it('keeps wires attached when components move or rotate', () => {
    const c: Circuit = { nodes: [{ id: 'a', type: 'switch', x: 40, y: 40 }, { id: 'g', type: 'not', x: 400, y: 200 }], wires: [w('1', 'a', 'g', 'a')] };
    const r1 = routeAll(c).get('1')!;
    const moved = { ...c, nodes: c.nodes.map((m) => (m.id === 'g' ? { ...m, x: 500, y: 300 } : m)) };
    const r2 = routeAll(moved).get('1')!;
    const end = (pts: { x: number; y: number }[]) => pts[pts.length - 1];
    expect(end(r1.points)).toMatchObject({ x: port(c.nodes[1], 'a', 'in').x, y: port(c.nodes[1], 'a', 'in').y });
    expect(end(r2.points)).toMatchObject({ x: 500, y: port(moved.nodes[1], 'a', 'in').y });
    // Right angles only
    for (let i = 1; i < r2.points.length; i++) {
      const [p, q] = [r2.points[i - 1], r2.points[i]];
      expect(p.x === q.x || p.y === q.y).toBe(true);
    }
    const rotated = { ...c, nodes: c.nodes.map((m) => (m.id === 'g' ? { ...m, props: { rot: 180 } } : m)) };
    const r3 = routeAll(rotated).get('1')!;
    expect(end(r3.points)).toMatchObject(port(rotated.nodes[1], 'a', 'in'));
  });
});

describe('Devices and worlds', () => {
  it('applies sensor thresholds and directions', () => {
    const t = sensorByType.get('thermo');
    expect(readDevice(t, 30)).toBe(true);
    expect(readDevice(t, 18)).toBe(false);
    expect(readDevice(t, 18, { above: false })).toBe(true);
    expect(readDevice(sensorByType.get('ldr'), 5)).toBe(true);
    expect(readDevice(sensorByType.get('ldr'), true)).toBe(true);
  });

  it('the cat walks through the motion sensor beam at night', () => {
    let s = street.release(street.initial(true), 'cat');
    const seen: boolean[] = [];
    for (let i = 0; i < 200; i++) {
      s = street.step(s, 0.05);
      seen.push(!!street.sense(s).motion);
    }
    const first = seen.indexOf(true);
    const last = seen.lastIndexOf(true);
    expect(first).toBeGreaterThan(0);
    expect(last).toBeLessThan(seen.length - 1);
    expect(seen.slice(first, last + 1).every(Boolean)).toBe(true);
    expect(s.walkers).toHaveLength(0);
    expect(BEAM.from).toBeLessThan(BEAM.to);
  });

  it('the sun sets gradually and the darkness sensor switches', () => {
    let s = { ...street.initial(false), target: 5 };
    const ldr = sensorByType.get('ldr');
    expect(readDevice(ldr, street.sense(s).dark as number)).toBe(false);
    for (let i = 0; i < 10; i++) s = street.step(s, 0.1);
    expect(s.light).toBeLessThan(90);
    for (let i = 0; i < 40; i++) s = street.step(s, 0.1);
    expect(readDevice(ldr, street.sense(s).dark as number)).toBe(true);
  });

  it('the supermarket door never closes on a customer', () => {
    let s = shop.add(shop.initial(), 'outside');
    let open = true;
    for (let i = 0; i < 300; i++) {
      // Circuit switches the door off as soon as the customer is in the doorway.
      if (s.customers.some(shop.inDoorway)) open = false;
      const before = s;
      s = shop.step(s, open, 0.02);
      if (before.customers.some(shop.inDoorway)) expect(s.door).toBeGreaterThanOrEqual(before.door);
    }
    expect(DOORWAY.to).toBeGreaterThan(DOORWAY.from);
  });

  it('customers wait at a closed door', () => {
    let s = shop.add(shop.initial(), 'outside');
    for (let i = 0; i < 200; i++) s = shop.step(s, false, 0.05);
    expect(s.customers[0].x).toBeLessThan(DOORWAY.from);
    expect(s.customers[0].waiting).toBeGreaterThan(0);
  });

  it('the greenhouse soil dries and the sprinkler waters it', () => {
    let dry = greenhouse.initial();
    let wet = greenhouse.initial();
    for (let i = 0; i < 20; i++) {
      dry = greenhouse.step(dry, { sprinkler: false, vent: false }, 0.25);
      wet = greenhouse.step(wet, { sprinkler: true, vent: false }, 0.25);
    }
    expect(dry.moisture).toBeLessThan(45);
    expect(wet.moisture).toBeGreaterThan(dry.moisture);
    expect(wet.tank).toBeLessThan(70);
  });
});
