const assert = require('node:assert/strict'),
  { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/itcraft-browser-config' },
  });
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const url = process.env.URL || 'http://localhost:4260/#/';
  const canteen = process.argv.includes('--canteen');
  const project = canteen ? 'canteen' : 'novafest',
    table = canteen ? 'tblOrders' : 'tblVisitors';
  const labels = canteen
    ? ['Student ID', 'Year Group']
    : ['Surname', 'Age', 'Year Group'];
  const columns = canteen
    ? ['StudentName', 'StudentID', 'YearGroup']
    : ['FirstName', 'Surname', 'Age', 'YearGroup'];
  const values = canteen ? ['Robin', '105', '9'] : ['Robin', 'Demo', '19', '9'];
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname))
    throw Error('Run the fixture only against a local test server.');
  const errors = [];
  p.on('pageerror', (e) => {
    console.log('PAGE ERROR', e.message);
    errors.push(e.message);
  });
  p.setDefaultTimeout(6500);
  const go = async (path) => {
    await p.goto(url + path);
    await p.waitForTimeout(400);
  };
  const btn = (name, q = p) =>
      q.getByRole('button', { name, exact: true }).first(),
    link = (name, q = p) => q.getByRole('link', { name, exact: true }).first();
  const shot = async (label) => {
    console.log(label);
    if (process.env.SHOTS)
      await p.screenshot({ path: `${process.env.SHOTS}/${project}-${label}.png` });
  };
  async function query(text) {
    const editor = p.getByLabel('Write your SQL');
    await editor.click();
    await editor.press('Control+a');
    await p.keyboard.insertText(text);
    await btn('Run SQL').click();
    await p.waitForTimeout(280);
  }
  try {
    await go('project/' + project);
    await shot('19-project');
    await btn('Start building').click();
    // The task card stays beside the studio and ticks fields as they are built.
    const guide = p.getByRole('complementary', { name: 'Project instructions' });
    await guide.getByText('Your task:').waitFor();
    const f = p.frameLocator('iframe');
    await f.locator('[data-type=text].tool-item').click();
    await f.locator('#setLabel').fill(canteen ? 'Student Name' : 'First Name');
    await f.locator('#valPresence').check();
    await f.locator('#setVerification').selectOption('reviewBeforeSubmit');
    for (const label of labels) {
      await f.locator('[data-type=text].tool-item').click();
      await f.locator('#setLabel').fill(label);
      if (label === 'Surname') await f.locator('#valPresence').check();
      else {
        await f.locator('#setDataType').selectOption('Integer');
        if (label !== 'Year Group') await f.locator('#valTypeCheck').check();
        else {
          await f.locator('#valRangeEnabled').check();
          await f.locator('#valRangeMin').fill('7');
          await f.locator('#valRangeMax').fill('11');
        }
      }
    }
    await f.locator('.tool-item[data-type=submit]').click();
    await btn('Add screen', f).click();
    await f.getByLabel('Screen name').fill('Welcome');
    await f.locator('select[name=template]').selectOption('Welcome');
    await btn('Create screen', f).click();
    assert.equal(
      await guide.locator('.project-items [data-ok=true]').count(),
      values.length + 1,
    );
    await shot('16-screens');
    await btn('Registration', f).click();
    await btn('Switch theme').click();
    await shot('22-dark-form');
    await btn('Switch theme').click();
    await btn('Check requirements').click();
    await p.getByText('Requirements met.').waitFor();
    await link('SQLCraft').click();
    await p.getByText('SQLite ready').waitFor();
    await btn('Create database').click();
    await shot('13-create');
    await btn('Create database', p.locator('dialog')).click();
    await btn('Create table').click();
    await shot('14-designer');
    await btn('Cancel').click();
    await query(
      'CREATE TABLE ' +
        table +
        ' (ID INTEGER PRIMARY KEY, ' +
        (canteen
          ? 'StudentName TEXT NOT NULL,StudentID INTEGER,YearGroup INTEGER'
          : 'FirstName TEXT NOT NULL,Surname TEXT,Age INTEGER,YearGroup INTEGER') +
        ');',
    );
    await p.locator('summary').filter({ hasText: table }).waitFor();
    // Bind each input (Push) to its column, then wire the button in Backend.
    await link('Studio').click();
    await p.waitForTimeout(800);
    await f.locator('#screens').getByRole('button', { name: /Registration/ }).click();
    const fieldLabels = [canteen ? 'Student Name' : 'First Name', ...labels];
    for (const [i, column] of columns.entries()) {
      await f.locator('.field-block').filter({ hasText: fieldLabels[i] }).first().click();
      await f.locator('input[name=bindingMode][value=push]').check();
      await f.getByLabel('Database', { exact: true }).selectOption(canteen ? 'CanteenDB' : 'NovaFestDB');
      await f.getByLabel('Table', { exact: true }).selectOption(table);
      await f.getByLabel('Field', { exact: true }).selectOption(column);
    }
    await link('Backend').click();
    await p.locator('.backend-nav').getByRole('button', { name: /^btn/ }).first().click();
    for (const action of ['Validate form', 'Insert record', 'Navigate to screen']) {
      await p.locator('.add-action select').selectOption({ label: action });
      if (action === 'Insert record')
        await p.locator('.action-form').getByLabel('Table').selectOption(table);
      if (action === 'Navigate to screen')
        await p.locator('.action-form').getByLabel('Screen').selectOption({ label: 'Welcome' });
    }
    await p.getByText('Syntax checked: no errors').waitFor();
    await shot('17-actions');
    await link('Connections').click();
    await p.getByRole('heading', { name: 'Database connections' }).waitFor();
    await shot('18-mapping');
    await link('Studio').click();
    await p.waitForTimeout(800);
    await f.locator('#screens').getByRole('button', { name: /Registration/ }).click();
    await f.locator('[data-tab=test]').click();
    await f.locator('#testSubmitBtn').click();
    await f.getByText(/Validation failed|Submission blocked/).first().waitFor();
    async function submit(frame) {
      for (const [i, k] of values.entries())
        await frame.locator('#test_txt_' + (i + 1)).fill(k);
      // First click opens review-before-submit; the second confirms.
      await frame.locator('#testSubmitBtn').click();
      await frame.locator('#testSubmitBtn').click();
    }
    await submit(f);
    await f.getByText(/Opening Welcome screen|Record inserted successfully/).first().waitFor();
    await link('SQLCraft').click();
    await query('SELECT * FROM ' + table + ';');
    await p.getByText('Robin', { exact: true }).waitFor();
    await query(
      'SELECT ' + columns.slice(0, 2).join(', ') + ' FROM ' + table + ';',
    );
    await query(
      'SELECT * FROM ' +
        table +
        ' WHERE ' +
        (canteen ? 'YearGroup = 9' : 'Age >= 18') +
        ';',
    );
    await link('Testing').click();
    await p.waitForTimeout(450);
    for (let i = 0; i < values.length; i++) {
      await p.getByRole('button', { name: 'Run test' }).nth(i).click();
      await p
        .locator('tbody tr')
        .nth(i)
        .getByText('Pass', { exact: true })
        .waitFor();
    }
    await btn('Test full application').click();
    const trial = p.frameLocator('.trial iframe');
    await submit(trial);
    await trial.getByText(/no record saved/i).first().waitFor();
    await link('SQLCraft').click();
    await query('SELECT * FROM ' + table + ';');
    await p
      .locator('.sc-result')
      .getByText(/1 records/)
      .waitFor();
    await p.reload();
    for (let n = 2; n <= 10; n++) {
      await p
        .locator('.project-stages a')
        .nth(n - 1)
        .click();
      if (n === 10) {
        for (let i = 0; i < 13; i++)
          await p.locator('textarea').nth(i).fill('Development fixture only');
        await btn('Submit project').click();
        await p.getByText(/Final version saved/).waitFor();
      } else {
        await btn('Check requirements').click();
        await p.getByText('Requirements met.').waitFor();
      }
      await shot('stage-' + n);
      console.log('verified step', n);
    }
    await p.reload();
    await p.getByText('10 of 10 stages completed').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS');
  } catch (e) {
    console.error(e.message);
    console.log((await p.locator('body').innerText()).slice(-600));
    await p.screenshot({ path: `/tmp/problem-${project}.png` });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
