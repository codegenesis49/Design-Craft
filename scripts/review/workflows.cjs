const assert = require('node:assert/strict'),
  { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/itcraft-browser-config' },
  });
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const url = process.env.URL || 'http://localhost:4260/#/';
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
  async function shot(name) {
    for (const [width, height] of process.env.FAST
      ? []
      : [
          [1366, 768],
          [1440, 900],
        ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(160);
      const layout = await p.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ]);
      assert(layout[0] <= width, 'Overflow: ' + name);
      await p.screenshot({ path: '/tmp/shots/' + width + '-' + name + '.png' });
    }
    console.log(name);
  }
  async function query(text) {
    const editor = p.getByLabel('Write your SQL');
    await editor.click();
    await editor.press('Control+a');
    await p.keyboard.insertText(text);
    await btn('Run SQL').click();
    await p.waitForTimeout(280);
  }
  try {
    await go('');
    await p.locator('.tool-grid').waitFor();
    await shot('01-home');
    await go('register');
    await shot('02-guest');
    await btn('Student').click();
    await shot('03-join');
    await btn('Teacher').click();
    await shot('04-teacher');
    await btn('Guest').click();
    await p.getByLabel(/Fictional nickname/).fill('River');
    await btn('Start exploring').click();
    await shot('05-dashboard');
    await go('sqlcraft');
    await p.getByText('SQLite ready').waitFor();
    await btn('Run SQL').click();
    await p
      .getByText(/6 records/)
      .first()
      .waitFor();
    await shot('12-workspace');
    await btn('Light theme').click();
    await shot('12-light');
    await go('sqlcraft/j277/2');
    await query('SELECT * FROM tblMusic;');
    await btn('Submit answer').click();
    await p.getByText('Challenge complete.').waitFor();
    await shot('15-challenge');
    await go('project/novafest');
    await shot('19-project');
    await btn('Start building').click();
    await link('Open FormCraft').click();
    const f = p.frameLocator('iframe');
    await f.locator('[data-type=text].tool-item').click();
    await f.locator('#setLabel').fill('First Name');
    await f.locator('#valPresence').check();
    await f.locator('.tool-item[data-type=submit]').click();
    for (const [i, kind] of [
      'Validate form',
      'Insert database record',
      'Navigate to screen',
    ].entries()) {
      await btn('+ Add action', f).click();
      await f
        .getByLabel('Action ' + (i + 1), { exact: true })
        .selectOption({ label: kind });
    }
    await btn('Add screen', f).click();
    await f.getByLabel('Screen name').fill('Welcome');
    await f.locator('select[name=template]').selectOption('Welcome');
    await btn('Create screen', f).click();
    await shot('16-screens');
    await btn('Registration', f).click();
    await f.locator('.field-block[data-type=submit]').click();
    await f.getByLabel('Target screen').selectOption({ label: 'Welcome' });
    await shot('17-actions');
    await btn('Switch theme').click();
    await shot('22-dark-form');
    await btn('Switch theme').click();
    await link('SQLCraft').click();
    await p.getByText('SQLite ready').waitFor();
    await btn('Create database').click();
    await shot('13-create');
    await btn('Create database', p.locator('dialog')).click();
    await btn('Create table').click();
    await shot('14-designer');
    await btn('Cancel').click();
    await query(
      'CREATE TABLE tblVisitors (ID INTEGER PRIMARY KEY, FirstName TEXT NOT NULL);',
    );
    await p.locator('summary').filter({ hasText: 'tblVisitors' }).waitFor();
    await link('Connections').click();
    await p.getByLabel('Destination table').selectOption('tblVisitors');
    await p.locator('.mapping-line select').first().selectOption('FirstName');
    await btn('Test connection').click();
    await p.getByText(/Test passed/).waitFor();
    await btn('Save connection').click();
    await p.getByText(/Connected ·/).waitFor();
    await shot('18-mapping');
    await link('FormCraft').click();
    await f.locator('[data-tab=test]').click();
    await f.locator('#testSubmitBtn').click();
    await f.getByText(/Submission blocked/).waitFor();
    await f.locator('#test_txt_1').fill('Robin');
    await f.locator('#testSubmitBtn').click();
    await f.getByText('Opened Welcome').waitFor();
    await link('SQLCraft').click();
    await query('SELECT * FROM tblVisitors;');
    await p.getByText('Robin', { exact: true }).waitFor();
    await link('Testing').click();
    await p.waitForTimeout(280);
    await btn('Run test').click();
    await p.getByText('Pass', { exact: true }).waitFor();
    await shot('20-testing');
    await btn('User testing and evaluation').click();
    await shot('21-feedback');
    await go('sqlcraft');
    await query('SELECT * FROM tblMusic;');
    await p
      .locator('.sc-result')
      .getByText(/20 records/)
      .first()
      .waitFor();
    await btn('Duplicate database').click();
    await btn('Duplicate').click();
    await query(
      'DELETE FROM tblMusic WHERE TrackID=1; SELECT * FROM tblMusic;',
    );
    await p
      .getByText(/19 records/)
      .first()
      .waitFor();
    await p.getByRole('button', { name: /^Music Library Protected/ }).click();
    await query('SELECT * FROM tblMusic;');
    await p
      .locator('.sc-result')
      .getByText(/20 records/)
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS');
  } catch (e) {
    console.error(e.message);
    console.log((await p.locator('body').innerText()).slice(-600));
    await p.screenshot({ path: '/tmp/problem.png' });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
