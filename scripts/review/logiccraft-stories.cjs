// LogicCraft story scenes, through the UI only: for each of challenge 2 and challenges 51-58,
// place the parts, wire them, play the scene, try every combination and check
// that the circuit gets full marks; then fail the first four with a wrong gate.
// Run with the dev server on :4260:
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/logiccraft-stories.cjs [51 52 ...]
const { chromium } = require('playwright-core');

const shots = process.env.SHOTS || '/tmp';
const base = process.env.BASE || 'http://localhost:4260/';
// parts in the order they are added; wires as [from, to, input port]; play = [button, seconds to wait, picture name]
const PLANS = {
  2: { parts: ['Movement sensor', 'LED night-light'], wires: [[0, 1, 'in']], play: [[null, 0.5, 'dark'], ['Child walks to the bathroom', 3.6, 'light'], [null, 3.5]] },
  51: { parts: ['Stone A', 'Stone B', 'AND', 'Cage gate'], wires: [[0, 2, 'a'], [1, 2, 'b'], [2, 3, 'in']], play: [['Bella steps on stone A', 3.2, 'one-friend'], ['Max steps on stone B', 4, 'rescued'], ['Max steps off stone B', 2.6, 'caged-again']] },
  52: { parts: ['Left pad', 'Right pad', 'OR', 'Crossing light'], wires: [[0, 2, 'a'], [1, 2, 'b'], [2, 3, 'in']], play: [['Child arrives on the left', 2.6, 'waiting'], ['Grandad arrives on the right', 3, 'crossing']] },
  53: { parts: ['Track sensor', 'Keeper’s switch', 'OR', 'Train barrier'], wires: [[0, 2, 'a'], [1, 2, 'b'], [2, 3, 'in']], play: [['Train is coming', 0.6], ['Send a car', 3, 'train'], [null, 3.5], ['Keeper presses the switch', 1.6, 'keeper']] },
  54: { parts: ['Duck sensor', 'NOT', 'Traffic light'], wires: [[0, 1, 'a'], [1, 2, 'in']], play: [[null, 1, 'green'], ['Ducks cross the road', 0.2], ['Send a car', 2.6, 'ducks']] },
  55: { parts: ['Car pad', 'Duck sensor', 'NOT', 'AND', 'Traffic light'], wires: [[1, 2, 'a'], [0, 3, 'a'], [2, 3, 'b'], [3, 4, 'in']], play: [['Ducks cross the road', 0.2], ['Send a car', 2.8, 'ducks']] },
  56: { parts: ['Left pad', 'Right pad', 'Siren sensor', 'OR', 'NOT', 'AND', 'Crossing light'], wires: [[0, 3, 'a'], [1, 3, 'b'], [2, 4, 'a'], [3, 5, 'a'], [4, 5, 'b'], [5, 6, 'in']], play: [['Child arrives on the left', 0.1], ['Call an ambulance', 4.9, 'ambulance']] },
  57: { parts: ['Stone A', 'Stone B', 'Dragon sensor', 'AND', 'NOT', 'AND', 'Cage gate'], wires: [[0, 3, 'a'], [1, 3, 'b'], [2, 4, 'a'], [3, 5, 'a'], [4, 5, 'b'], [5, 6, 'in']], play: [['Wake the dragon', 0.2], ['Bella steps on stone A', 0.1], ['Max steps on stone B', 2.5, 'awake'], ['Sing the dragon to sleep', 3.2, 'rescued']] },
  58: { parts: ['Timer A', 'Timer B', 'NOT', 'AND', 'Green lamp'], wires: [[1, 2, 'a'], [0, 3, 'a'], [2, 3, 'b'], [3, 4, 'in']], play: [['Next step', 1, 'step2'], ['Next step', 1.6, 'step3-green'], ['Run the timer', 5]] },
};

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}: ${msg}`); if (!cond) failed++; };

async function run(browser, n, wrongGate) {
  const plan = PLANS[n];
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource|net::ERR/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await p.goto(base + '#/systemscraft/logic/challenge/' + n);
  await p.waitForSelector('.lg-canvas');
  const ids = [];
  for (const raw of plan.parts) {
    const name = wrongGate && (raw === 'AND' || raw === 'OR') ? wrongGate : raw;
    const before = await p.$$eval('[data-node]', (ns) => ns.map((x) => x.getAttribute('data-node')));
    const gate = ['AND', 'OR', 'NOT'].includes(name);
    const items = p.locator('.lg-library .lg-item');
    await (gate ? items.filter({ hasText: new RegExp(`^${name}\\b`) }) : items.filter({ hasText: name })).first().click();
    await p.waitForFunction((k) => document.querySelectorAll('[data-node]').length > k, before.length);
    ids.push((await p.$$eval('[data-node]', (ns) => ns.map((x) => x.getAttribute('data-node')))).find((x) => !before.includes(x)));
  }
  const centre = async (port) => {
    const b = await p.locator(`[data-port="${port}"]`).first().boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  for (const [from, to, input] of plan.wires) {
    const a = await centre(`${ids[from]}:out:out`);
    const z = await centre(`${ids[to]}:${input}:in`);
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 4 });
    await p.mouse.move(z.x, z.y, { steps: 4 });
    await p.mouse.up();
  }
  const notices = [];
  for (const [label, secs, pic] of plan.play) {
    if (label) await p.locator('.lg-sim-controls .lg-ctl').getByText(label, { exact: true }).click();
    const end = Date.now() + secs * 1000;
    while (Date.now() < end) {
      const t = await p.locator('.lg-sim-notice').textContent({ timeout: 60 }).catch(() => null);
      if (t && notices[notices.length - 1] !== t) notices.push(t);
      await p.waitForTimeout(80);
    }
    if (pic && !wrongGate) await p.screenshot({ path: `${shots}/s${n}-${pic}.png` });
  }
  if (!wrongGate) ok(!notices.some((t) => /failed|Watch out|Oh no|Ouch|should come on|stuck behind|together/i.test(t)), `${n}: a correct circuit causes no accidents (${notices.join(' | ')})`);
  // Try every combination from the truth table, then check.
  await p.locator('.lg-toolbar button[title="Truth table"]').first().click();
  const rows = p.locator('.lg-tt tbody tr, .lg-table tbody tr');
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    await rows.nth(i).click();
    await p.waitForTimeout(1900);
  }
  await p.getByRole('button', { name: /Check circuit/ }).first().click();
  await p.waitForTimeout(500);
  const text = await p.locator('.lg-studio, main, body').first().innerText();
  if (process.env.DEBUG) console.log(n, count, text.slice(-1500));
  const score = text.match(/(\d+)\s*\/\s*(\d+)/g);
  await p.screenshot({ path: `${shots}/s${n}-${wrongGate ? 'wrong' : 'checked'}.png` });
  // A new status message takes the place of "Your circuit works".
  const works = /Your circuit works|New status:/.test(text);
  const untried = /have not been tried/.test(text);
  if (wrongGate) ok(!works, `${n}: ${wrongGate} is not accepted`);
  else ok(works && !untried, `${n}: full marks (${score}), every combination tried`);
  ok(!errors.length, `${n}: no page errors ${errors.join('; ')}`);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const wanted = process.argv.slice(2).map(Number).filter(Boolean);
  const list = wanted.length ? wanted : Object.keys(PLANS).map(Number);
  // Two at a time keeps the animation clock honest on a small machine.
  for (let i = 0; i < list.length; i += 2)
    await Promise.all(list.slice(i, i + 2).map((n) => run(browser, n).catch((e) => ok(false, `${n}: ${e.message.slice(0, 400)}`))));
  if (!wanted.length || process.env.WRONG)
    await Promise.all([[51, 'OR'], [52, 'AND']].map(([n, g]) => run(browser, n, g).catch((e) => ok(false, `${n} wrong: ${e.message.slice(0, 300)}`))));
  await browser.close();
  console.log(failed ? `${failed} FAILED` : 'All passed');
  process.exit(failed ? 1 : 0);
})();
