// End-to-end check of FormCraft database binding and events (work package D7).
// Run with the dev server on port 4260: node scripts/review/formcraft-backend.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const SHOTS = process.env.SHOTS || '/tmp/shots';
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const url = process.env.URL || 'http://localhost:4260/#/';
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  p.setDefaultTimeout(8000);
  const btn = (name, q = p) => q.getByRole('button', { name, exact: true }).first();
  const link = (name, q = p) => q.getByRole('link', { name, exact: true }).first();
  const shot = (name) => p.screenshot({ path: `${SHOTS}/${name}.png` }).then(() => console.log('shot', name));
  async function query(text) {
    const editor = p.getByLabel('Write your SQL');
    await editor.click();
    await editor.press('Control+a');
    await p.keyboard.insertText(text);
    await btn('Run SQL').click();
    await p.waitForTimeout(400);
  }
  // 1-3. Create NovaFestDB and tblVisitors in SQLCraft.
  await p.goto(url + 'sqlcraft/sandbox');
  await p.getByText('SQLite ready').waitFor();
  await btn('Create database').click();
  await p.locator('dialog').getByLabel('Database name').fill('NovaFestDB');
  await btn('Create database', p.locator('dialog')).click();
  await p.waitForTimeout(500);
  await query('CREATE TABLE tblVisitors (VisitorID INTEGER PRIMARY KEY, FirstName TEXT NOT NULL, Surname TEXT NOT NULL, Age INTEGER NOT NULL);');
  await p.locator('summary').filter({ hasText: 'tblVisitors' }).waitFor();

  // 4-6. Open FormCraft; build the Registration screen with three inputs.
  await p.goto(url + 'formcraft');
  await p.waitForTimeout(800);
  const f = p.frameLocator('iframe');
  const add = async (label, setup) => {
    await f.locator('[data-type=text].tool-item').click();
    await f.locator('#setLabel').fill(label);
    if (setup) await setup();
  };
  await add('First Name', () => f.locator('#valPresence').check());
  await add('Surname', () => f.locator('#valPresence').check());
  await add('Age', async () => {
    await f.locator('#setDataType').selectOption('Integer');
    await f.locator('#valTypeCheck').check();
    await f.locator('#valRangeEnabled').check();
    await f.locator('#valRangeMin').fill('13');
    await f.locator('#valRangeMax').fill('120');
  });
  // 7. Bind the three inputs (Push) to tblVisitors.
  for (const [name, field] of [['txtFirstName', 'FirstName'], ['txtSurname', 'Surname'], ['txtAge', 'Age']]) {
    await f.locator('.field-block').filter({ hasText: field === 'FirstName' ? 'First Name' : field }).first().click();
    assert.equal(await f.locator('#setIdentifier').inputValue(), name);
    await f.locator('input[name=bindingMode][value=push]').check();
    await f.getByLabel('Database', { exact: true }).selectOption('NovaFestDB');
    await f.getByLabel('Table', { exact: true }).selectOption('tblVisitors');
    await f.getByLabel('Field', { exact: true }).selectOption(field);
    await f.getByText(`${name}.value → tblVisitors.${field}`).waitFor();
  }
  await f.locator('.binding-status.ok').waitFor();
  await shot('04-formcraft-textbox-database');
  await f.locator('.tool-item[data-type=submit]').click();
  await f.locator('#setLabel').fill('Register');

  // 9. Welcome screen with a label bound with Get.
  await btn('Add screen', f).click();
  await f.getByLabel('Screen name').fill('Welcome');
  await f.locator('select[name=template]').selectOption('Blank');
  await btn('Create screen', f).click();
  await f.locator('[data-type=label].tool-item').click();
  await f.locator('#setLabel').fill('Welcome text');
  await f.locator('#setIdentifier').fill('lblWelcome');
  await f.locator('#setIdentifier').press('Tab');
  await f.locator('[data-type=label].tool-item').click();
  await f.locator('#setLabel').fill('Visitor first name');
  await f.locator('#setIdentifier').fill('lblFirstName');
  await f.locator('#setIdentifier').press('Tab');
  await f.locator('input[name=bindingMode][value=get]').check();
  await f.getByLabel('Table', { exact: true }).selectOption('tblVisitors');
  await f.getByLabel('Field', { exact: true }).selectOption('FirstName');
  await f.getByText('tblVisitors.FirstName → lblFirstName.text').waitFor();
  await shot('05-formcraft-label-get');

  // Connections page reflects the same bindings.
  await link('Connections').click();
  await p.getByRole('heading', { name: 'Database connections' }).waitFor();
  await p.getByLabel('Project database').selectOption('NovaFestDB');
  await btn('Test connection').click();
  await p.getByText(/Checked against the saved schema/).waitFor();
  assert.equal(await p.locator('.mapping-table tbody tr').count(), 4);
  assert.equal(await p.locator('.mapping-table tr[data-level=ok]').count(), 4);
  await shot('06-formcraft-connections');

  // 8. Register button actions in Backend (visual).
  await link('Backend').click();
  await p.locator('.backend-nav').getByRole('button', { name: /btnRegister/ }).click();
  for (const action of ['Validate form', 'Insert record', 'Navigate to screen']) {
    await p.locator('.add-action select').selectOption({ label: action });
    if (action === 'Insert record') {
      await p.locator('.action-form').getByLabel('Table').selectOption('tblVisitors');
      await p.locator('.action-form').getByLabel('Save the new ID in session as').fill('visitor_id');
    }
    if (action === 'Navigate to screen')
      await p.locator('.action-form').getByLabel('Screen').selectOption({ label: 'Welcome' });
  }
  await p.getByText('Syntax checked: no errors').waitFor();
  const generated = await p.locator('.code-preview pre').innerText();
  assert.match(generated, /record_id = db\.insert\("tblVisitors"/);
  assert.match(generated, /navigate\("Welcome"\)/);
  await shot('07-formcraft-backend-visual');

  // 10. Welcome on_load in code mode (hand-written, from the brief).
  await p.locator('.backend-nav').getByRole('button', { name: /Welcome/ }).click();
  await btn('Code Editor').click();
  const editor = p.getByLabel('Code for on_load');
  await editor.click();
  await editor.press('Control+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(
    'def on_load():\n    visitor = db.find_one("tblVisitors", {"VisitorID": session.get("visitor_id")})\n    if visitor is not None:\n        lblWelcome.text = "Welcome, " + visitor["FirstName"]\n        lblFirstName.text = visitor["FirstName"]\n    else:\n        navigate("Registration")\n',
  );
  await p.waitForTimeout(300);
  // CodeMirror auto-indents typed newlines; normalise by reading back.
  await p.getByText('Syntax checked: no errors').waitFor();
  await btn('Visual Actions').click();
  await p.getByText(/cannot be shown as visual actions/).waitFor();
  await btn('Code Editor').click();
  await shot('08-formcraft-backend-code');

  // 11-14. Preview: invalid data is rejected, valid data inserted once.
  await link('Studio').click();
  await p.waitForTimeout(800);
  await f.locator('#screens').getByRole('button', { name: /Registration/ }).click();
  await f.locator('[data-tab=test]').click();
  const reg = f.locator('#testScreen');
  const inputs = reg.locator('input');
  await inputs.nth(0).fill('Ada');
  await inputs.nth(1).fill('Lovelace');
  await inputs.nth(2).fill('9');
  await reg.getByRole('button', { name: 'Register' }).click();
  await f.getByText(/Validation failed/).first().waitFor();
  await f.getByText(/The event stopped/).waitFor();
  await inputs.nth(2).fill('15');
  await reg.getByRole('button', { name: 'Register' }).click();
  await f.locator('.test-screen-label', { hasText: 'Welcome, Ada' }).waitFor();
  await f.getByText('Generated VisitorID: 1').waitFor();
  await shot('09-registration-welcome-simulation');

  // 15-17. SQLCraft shows exactly one record.
  await link('SQLCraft').click();
  await p.getByText('SQLite ready').waitFor();
  await query('SELECT * FROM tblVisitors;');
  await p.getByRole('cell', { name: 'Lovelace', exact: true }).waitFor();
  const rows = await p.locator('table').last().locator('tbody tr').count();
  assert.equal(rows, 1, 'exactly one record');
  await shot('10-sqlcraft-records');

  // 18-19. Back to FormCraft: screens and bindings intact.
  await link('Back to FormCraft').click();
  await link('Connections').click();
  await p.getByText(/Checked against the saved schema|Bindings are only shown/).waitFor();
  assert.equal(await p.locator('.mapping-table tbody tr').count(), 4);
  // 20. Reload: everything persisted in the browser workspace.
  await p.reload();
  await p.waitForTimeout(800);
  assert.equal(await p.locator('.mapping-table tbody tr').count(), 4);
  console.log('FormCraft database binding workflow passed');
  await browser.close();
})().catch(async (e) => {
  console.error(e);
  process.exit(1);
});
