// Follows the task card literally for every pathway of both guided projects:
// each field, rule and verification it lists must be ticked and pass the check.
// Run with the dev server on port 4260: node scripts/review/project-guides.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const url = process.env.URL || 'http://localhost:4260/#/';
const SHOTS = process.env.SHOTS;
const pathways = [
  ['novafest', 'Foundation'],
  ['novafest', 'Advanced'],
  ['canteen', 'Foundation'],
  ['canteen', 'Intermediate'],
  ['canteen', 'Advanced'],
];
const tools = {
  'Text / number box': 'text',
  'Password input': 'password',
  'Dropdown list': 'select',
  'Submit button': 'submit',
};
async function walk(browser, [project, level]) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
  });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  p.setDefaultTimeout(8000);
  const guide = p.getByRole('complementary', { name: 'Project instructions' });
  const f = p.frameLocator('iframe');
  const items = () =>
    guide.locator('.project-items li').evaluateAll((list) =>
      list.map((li) => ({
        label: li.querySelector('strong').textContent,
        detail: li.querySelector('small')?.textContent ?? '',
      })),
    );
  const check = async () => {
    const list = guide.locator('.project-items li');
    await p.waitForTimeout(150);
    assert.equal(
      await guide.locator('.project-items [data-ok=true]').count(),
      await list.count(),
      `${project} ${level}: every item is ticked`,
    );
    await guide.getByRole('button', { name: 'Check requirements' }).click();
    await guide.getByText('Requirements met.').waitFor();
    if (SHOTS)
      await p.screenshot({
        path: `${SHOTS}/guide-${project}-${level}-${await guide
          .locator('[aria-current=step]')
          .innerText()}-${Date.now() % 1000}.png`,
      });
    await guide.getByRole('link', { name: 'Next stage' }).click();
  };
  const select = (label) =>
    f
      .locator('.field-block')
      .filter({ has: f.getByText(label, { exact: true }) })
      .first()
      .click();
  await p.goto(url + 'project/' + project);
  await p.getByRole('button', { name: level, exact: true }).click();
  await guide.getByRole('button', { name: 'Start building' }).click();

  // Stage 2: add each component with its label and data type.
  await guide.getByRole('heading', { name: 'Fields to add' }).waitFor();
  for (const { label, detail } of await items()) {
    const [tool, type] = detail.split(' · ');
    await f.locator(`.tool-item[data-type=${tools[tool]}]`).click();
    await f.locator('#setLabel').fill(label);
    if (type) await f.locator('#setDataType').selectOption(type);
  }
  await check();

  // Stage 3: set each rule with the values given.
  await guide.getByRole('heading', { name: 'Rules to set' }).waitFor();
  for (const { label, detail } of await items()) {
    await select(label);
    for (const rule of detail.split(' and ')) {
      const [name, value = ''] = rule.split(/: (.*)/);
      if (name === 'Presence check') await f.locator('#valPresence').check();
      else if (name === 'Data type check')
        await f.locator('#valTypeCheck').check();
      else if (name === 'Range check') {
        const [min, max] = value.split(' to ');
        await f.locator('#valRangeEnabled').check();
        await f.locator('#valRangeMin').fill(min);
        await f.locator('#valRangeMax').fill(max);
      } else if (name === 'Length check') {
        await f.locator('#valLengthEnabled').check();
        await f.locator('#valLengthMin').fill(value.match(/\d+/)[0]);
      } else if (name === 'Format check') {
        await f.locator('#valFormatEnabled').check();
        await f.locator('#valFormatType').selectOption({ label: value });
      } else if (name === 'Lookup check') {
        await f.locator('#valLookupEnabled').check();
        await f
          .locator('#valLookupValues')
          .fill(/^type/.test(value) ? 'Pizza, Pasta' : value);
      } else if (name === 'Input mask') {
        await f.locator('#valMaskEnabled').check();
        const custom = value.match(/^Custom mask (.*)/);
        await f
          .locator('#valMaskPattern')
          .selectOption(custom ? 'custom' : 'schoolId');
        if (custom) await f.locator('#valMaskCustom').fill(custom[1]);
      } else throw Error('No instruction for ' + rule);
    }
  }
  await check();

  // Stage 4: set each verification method.
  await guide.getByRole('heading', { name: 'Verification to set' }).waitFor();
  for (const { label, detail } of await items()) {
    if (label === 'One text box') {
      await f.locator('.field-block').first().click();
      await f.locator('#setVerification').selectOption('reviewBeforeSubmit');
      continue;
    }
    await select(label);
    if (/Double entry/.test(detail)) {
      await f.locator('#setVerification').selectOption('doubleEntryLinked');
      const target = detail.split('linked to ')[1];
      const value = await f
        .locator('#setVerificationTarget option')
        .filter({ hasText: target })
        .first()
        .getAttribute('value');
      await f.locator('#setVerificationTarget').selectOption(value);
    } else {
      await f.locator('#setVerification').selectOption('manualCheck');
      await f
        .locator('#setManualVerificationValue')
        .fill('parent@example.com');
    }
  }
  await check();
  // Later form changes do not undo the stages that are still correct.
  assert.equal(
    await guide.locator('.project-stages [data-done=true]').count(),
    4,
  );
  assert.deepEqual(errors, []);
  console.log('PASS', project, level);
  await context.close();
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const results = await Promise.allSettled(
    pathways.map((x) => walk(browser, x)),
  );
  await browser.close();
  results.forEach((r, i) => {
    if (r.status === 'rejected') {
      console.error('FAIL', ...pathways[i], r.reason.message);
      process.exitCode = 1;
    }
  });
})();
