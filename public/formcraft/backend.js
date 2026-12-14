// FormCraft identifiers, database bindings and events.
// This frame is sandboxed without same-origin access. It never touches a
// database: it asks the embedding lab, which validates every request against
// the learner's own SQLite schema. Events run in the lab's restricted
// interpreter; this frame only applies the returned results.

/* ---------------------------------------------------------- identifiers */
const PREFIXES = { label: 'lbl', submit: 'btn', select: 'cbo', checkbox: 'chk', confirm: 'chk', radio: 'opt', date: 'dtp' };
const RESERVED = new Set(['def', 'if', 'elif', 'else', 'and', 'or', 'not', 'is', 'in', 'None', 'True', 'False', 'pass', 'return', 'import', 'from', 'while', 'for', 'class', 'lambda', 'form', 'db', 'session', 'navigate', 'message', 'print', 'fail', 'str', 'int', 'float', 'len', 'round', 'record', 'record_id']);
const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
let catalog = [];
let projectDb = '';

function suggestName(f) {
  const words = String(f.label || '')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^(new|field|box|text|label)$/i.test(w))
    .slice(0, 4)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  return (PREFIXES[f.type] || 'txt') + (words.join('').replace(/^[0-9]+/, '') || 'Control');
}
function everyField() {
  snapshotCurrent();
  return screens.flatMap((s) => s.fields);
}
function snapshotCurrent() {
  const s = screens.find((x) => x.id === current);
  if (s) s.fields = state.fields;
}
function takenNames(except) {
  return new Set(everyField().filter((f) => f !== except).map((f) => (f.name || '').toLowerCase()));
}
function uniqueName(base, except) {
  const taken = takenNames(except);
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()) || RESERVED.has(name); i++) name = base + i;
  return name;
}
function nameProblem(name, field) {
  if (!IDENT.test(name)) return 'Use letters, digits and underscores, starting with a letter.';
  if (RESERVED.has(name)) return '"' + name + '" is a reserved word.';
  if (takenNames(field).has(name.toLowerCase())) return 'Another control is already called ' + name + '.';
  return '';
}
// Keep hand-written code working when a control is renamed.
function renameInCode(from, to) {
  if (!from || from === to) return;
  const pattern = new RegExp('\\b' + from + '(?=\\s*\\.)', 'g');
  const fix = (events) =>
    Object.values(events || {}).forEach((e) => {
      if (e && e.mode === 'code' && e.code) e.code = e.code.replace(pattern, to);
    });
  screens.forEach((s) => {
    fix(s.events);
    s.fields.forEach((f) => fix(f.events));
  });
}
function ensureIdentity(f) {
  if (!f.uid) f.uid = crypto.randomUUID();
  if (!f.name || nameProblem(f.name, f)) {
    f.name = uniqueName(suggestName(f), f);
    f.nameAuto = true;
  }
  return f;
}
const baseCreateField = createField;
createField = function (type) {
  const f = baseCreateField(type);
  delete f.uid;
  delete f.name;
  if (type === 'submit' && Array.isArray(f.actions)) {
    // The Next button template becomes a visual navigate action.
    f.events = { on_click: { mode: 'visual', actions: f.actions.map((a) => ({ id: crypto.randomUUID(), kind: 'navigate', screen: a.target })) } };
    delete f.actions;
  }
  return ensureIdentity(f);
};

// Duplicated screens get their own ids, uids and identifiers.
const baseRenderScreens = renderScreens;
renderScreens = function () {
  baseRenderScreens();
  const seen = new Set();
  let changed = false;
  screens.forEach((s) =>
    s.fields.forEach((f) => {
      if (!f.uid || seen.has(f.uid)) {
        const oldId = f.id;
        f.uid = crypto.randomUUID();
        f.id = f.id + '_' + f.uid.slice(0, 4);
        s.fields.forEach((o) => {
          if (o.verificationTargetId === oldId) o.verificationTargetId = f.id;
        });
        f.name = uniqueName(suggestName(f), f);
        f.nameAuto = true;
        changed = true;
      }
      seen.add(f.uid);
    }),
  );
  if (changed) queueMicrotask(save);
};

/* ---------------------------------------------------------- settings panel */
function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e[k] = v;
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.filter(Boolean));
  return e;
}
function section(id, title, icon) {
  const open = state.panelsOpen[id] !== false;
  const body = el('div', { class: 'accordion-body' + (open ? '' : ' collapsed'), id: 'body-' + id });
  const head = el('button', { type: 'button', class: 'accordion-header', 'aria-expanded': String(open), onclick: () => {
    state.panelsOpen[id] = !(state.panelsOpen[id] !== false);
    renderExtras();
  } }, el('span', { class: 'acc-title' }, icon ? el('span', { class: 'acc-icon', 'aria-hidden': 'true', text: icon }) : null, el('span', { text: title })), el('span', { class: 'accordion-toggle', text: open ? '−' : '+' }));
  return { root: el('div', { class: 'accordion-section', id: 'acc-' + id }, head, body), body };
}
function columnType(c) {
  return String(c.type || '').toUpperCase() || 'TEXT';
}
function compatible(field, column) {
  const t = columnType(column);
  const d = field.dataType || 'String';
  if (field.type === 'label') return true;
  if (d === 'Integer') return /INT/.test(t);
  if (d === 'Boolean') return /BOOL|INT/.test(t);
  if (['Real', 'Currency', 'Decimal', 'Percentage'].includes(d)) return /REAL|NUM|DEC|FLOA|DOUB/.test(t);
  if (d === 'Date') return /TEXT|DATE|CHAR/.test(t);
  return /TEXT|CHAR|CLOB|VARCHAR/.test(t) || t === '';
}
function bindingStatus(field) {
  const b = field.binding;
  if (!b) return null;
  if (!canStore(field) && (b.mode === 'push' || b.mode === 'readwrite'))
    return ['error', 'Passwords, confirmations and verification copies must not be stored.'];
  const db = catalog.find((d) => d.name === b.database);
  if (!b.database) return ['warn', 'Choose a database.'];
  if (!db) return ['error', 'Database ' + b.database + ' is missing. Refresh or create it in SQLCraft.'];
  if (!b.table) return ['warn', 'Choose a table.'];
  const table = db.tables.find((t) => t.name === b.table);
  if (!table) return ['error', 'Table ' + b.table + ' is missing.'];
  if (!b.field) return ['warn', 'Choose a field.'];
  const column = table.columns.find((c) => c.name === b.field);
  if (!column) return ['error', 'Field ' + b.field + ' is missing.'];
  if (column.pk && columnType(column) === 'INTEGER' && b.mode !== 'get')
    return ['warn', b.field + ' is generated by the database. Use a Get binding to display it.'];
  if (b.mode !== 'get' && !compatible(field, column))
    return ['warn', field.dataType + ' may not suit ' + b.field + ' (' + columnType(column) + ').'];
  const duplicate = everyField().some((o) => o !== field && o.binding && o.binding.mode !== 'get' && b.mode !== 'get' && o.binding.table === b.table && o.binding.field === b.field && screenOf(o) === screenOf(field));
  if (duplicate) return ['error', 'Another control on this screen already writes ' + b.field + '.'];
  return ['ok', 'Schema checked · ' + columnType(column)];
}
function screenOf(f) {
  return screens.find((s) => s.fields.includes(f))?.id;
}
function summary(field) {
  const b = field.binding;
  if (!b || !b.table || !b.field) return '';
  const prop = field.type === 'label' ? 'text' : 'value';
  const ctl = field.name + '.' + prop;
  const col = b.table + '.' + b.field;
  return b.mode === 'push' ? ctl + ' → ' + col : b.mode === 'get' ? col + ' → ' + ctl : ctl + ' ⇄ ' + col;
}
function select(label, value, options, onchange) {
  const s = el('select', { 'aria-label': label, onchange: (e) => onchange(e.target.value) });
  s.append(el('option', { value: '', text: 'Choose ' + label.toLowerCase() }));
  options.forEach((o) => {
    const opt = el('option', { value: o.value ?? o, text: o.text ?? o });
    if ((o.value ?? o) === value) opt.selected = true;
    s.append(opt);
  });
  return el('label', { class: 's-label' }, el('span', { text: label }), s);
}
function databasePanel(field) {
  const { root, body } = section('database', 'Database', '🗄');
  if (field.type === 'submit') return null;
  const isLabel = field.type === 'label';
  const modes = isLabel
    ? [['none', 'None'], ['get', 'Get — Read data']]
    : [['none', 'None'], ['push', 'Push — Write data'], ['get', 'Get — Read data'], ['readwrite', 'Read and write']];
  const mode = field.binding?.mode || 'none';
  const group = el('div', { class: 'binding-modes', role: 'radiogroup', 'aria-label': 'Binding type' });
  modes.forEach(([value, text]) => {
    const input = el('input', { type: 'radio', name: 'bindingMode', value, onchange: () => {
      if (value === 'none') delete field.binding;
      else field.binding = { database: field.binding?.database || projectDb || catalog[0]?.name || '', table: field.binding?.table || '', field: field.binding?.field || '', mode: value };
      save();
      renderExtras();
    } });
    input.checked = value === mode;
    group.append(el('label', { class: 's-check' }, input, el('span', { text: text })));
  });
  body.append(group);
  if (!isLabel && !canStore(field))
    body.append(el('p', { class: 'hint', text: 'Password, confirmation and verification controls are never stored. They can only use Get or None.' }));
  if (field.binding) {
    const b = field.binding;
    const db = catalog.find((d) => d.name === b.database);
    const table = db?.tables.find((t) => t.name === b.table);
    const column = table?.columns.find((c) => c.name === b.field);
    const change = (patch) => {
      Object.assign(b, patch);
      save();
      renderExtras();
    };
    body.append(
      select('Database', b.database, catalog.map((d) => d.name), (v) => change({ database: v, table: '', field: '' })),
      select('Table', b.table, db?.tables.map((t) => t.name) || [], (v) => change({ table: v, field: '' })),
      select('Field', b.field, table?.columns.map((c) => ({ value: c.name, text: c.name + (c.pk ? ' (primary key)' : '') })) || [], (v) => change({ field: v })),
      el('p', { class: 'binding-type' }, el('span', { text: 'Field data type: ' }), el('strong', { text: column ? columnType(column) : '—' })),
    );
    const [level, text] = bindingStatus(field);
    body.append(
      el('p', { class: 'binding-status ' + level, role: 'status' }, el('span', { 'aria-hidden': 'true', text: level === 'ok' ? '✓ ' : level === 'warn' ? '⚠ ' : '✕ ' }), el('span', { text: text })),
      summary(field) ? el('code', { class: 'binding-summary', text: summary(field) }) : null,
      el('p', { class: 'hint', text: 'A binding is a relationship. Records are only written when an event runs an Insert or Update action.' }),
    );
  }
  if (!catalog.length)
    body.append(el('p', { class: 'hint', text: 'No databases yet. Create one in SQLCraft, then refresh.' }));
  body.append(el('div', { class: 'row-actions' },
    button('Refresh schema', () => emit({ catalogRequest: true })),
    button('Open Connections', () => emit({ connections: true })),
  ));
  return root;
}
const ACTION_NAMES = { validate: 'Validate form', insert: 'Insert record', retrieve: 'Retrieve record', update: 'Update record', set_variable: 'Set variable', set_value: 'Set control value', set_label: 'Set label text', message: 'Display message', navigate: 'Navigate to screen', clear: 'Clear form' };
function eventsPanel(owner, names, title) {
  const { root, body } = section('events', title, '⚡');
  names.forEach((name) => {
    const e = owner.events?.[name];
    const row = el('div', { class: 'event-row' }, el('code', { text: name + '()' }));
    if (!e || (e.mode === 'visual' && !e.actions.length)) row.append(el('small', { text: 'No actions' }));
    else if (e.mode === 'code') row.append(el('small', { text: 'Code editor' }));
    else {
      const list = el('ol', { class: 'action-summary' });
      e.actions.forEach((a) => list.append(el('li', { text: ACTION_NAMES[a.kind] || a.kind })));
      row.append(list);
    }
    row.append(button('Edit in Backend', () => emit({ backend: { owner: owner.uid || owner.id, event: name } })));
    body.append(row);
  });
  return root;
}
function identityRow(field) {
  ensureIdentity(field);
  const wrap = el('div', { class: 'identity' });
  const input = el('input', { type: 'text', id: 'setIdentifier', value: field.name, spellcheck: 'false', autocomplete: 'off' });
  const problem = el('small', { class: 'error-msg', role: 'alert' });
  input.onchange = () => {
    const name = input.value.trim();
    const issue = nameProblem(name, field);
    if (issue) {
      problem.textContent = issue;
      input.value = field.name;
      return;
    }
    renameInCode(field.name, name);
    field.name = name;
    field.nameAuto = false;
    problem.textContent = '';
    save();
    renderExtras();
  };
  wrap.append(
    el('label', { class: 's-label' }, el('span', { text: 'Identifier (used in code)' }), input, problem),
    el('small', { class: 'hint uid', text: 'Internal ID: ' + field.uid.slice(0, 8) + ' · stays the same when you rename' }),
  );
  return wrap;
}
function renderExtras() {
  const host = byId('settingsAccordion');
  if (!host) return;
  host.querySelectorAll('.fc-extra').forEach((n) => n.remove());
  byId('identityHost')?.remove();
  const field = getSelectedField();
  const screen = screens.find((s) => s.id === current);
  const after = byId('acc-validation');
  const add = (node) => {
    if (!node) return;
    node.classList.add('fc-extra');
    after.after(node);
  };
  if (!field) {
    if (screen) add(eventsPanel(screen, ['on_load'], 'Screen events'));
    return;
  }
  const form = byId('settingsForm');
  const idHost = identityRow(field);
  idHost.id = 'identityHost';
  form.querySelector('label')?.after(idHost);
  if (field.type === 'submit') add(eventsPanel(field, ['on_click'], 'Actions and events'));
  else if (field.type !== 'label') add(eventsPanel(field, ['on_change'], 'Events'));
  add(databasePanel(field));
}
renderActions = function () {
  byId('actions').replaceChildren();
};
const baseRenderSettings = renderSettingsPanel;
renderSettingsPanel = function () {
  baseRenderSettings();
  renderExtras();
};
// Keep automatic identifiers in step with the label until the learner renames.
byId('setLabel').addEventListener('input', () => {
  const f = getSelectedField();
  if (!f || !f.nameAuto) return;
  const next = uniqueName(suggestName(f), f);
  if (next !== f.name) {
    renameInCode(f.name, next);
    f.name = next;
    const box = byId('setIdentifier');
    if (box) box.value = next;
  }
});

/* ---------------------------------------------------------- preview runtime */
const runtimeText = {};
buildLabelPreviewElement = function (field) {
  const lbl = document.createElement('label');
  lbl.className = 'test-screen-label';
  lbl.dataset.uid = field.uid || '';
  lbl.textContent = Object.prototype.hasOwnProperty.call(runtimeText, field.uid) ? runtimeText[field.uid] : field.label;
  applyFieldStyle(lbl, field);
  return lbl;
};
function silentValidity() {
  const errors = [];
  state.fields.forEach((field) => {
    if (field.type === 'submit' || field.type === 'label') return;
    const { errorMessage } = validateSingleField(field);
    if (errorMessage) errors.push(field.label + ': ' + errorMessage);
    if (field.verification === 'doubleEntryLinked') {
      const linked = state.fields.find((f) => f.id === field.verificationTargetId);
      const v = getFieldValue(field);
      if (!linked || v === '' || v !== getFieldValue(linked)) errors.push(field.label + ': the two values do not match');
    }
    if (field.verification === 'manualCheck') {
      const expected = String(field.manualVerificationValue || '');
      if (!expected || String(getFieldValue(field) ?? '') !== expected) errors.push(field.label + ': does not match the original source');
    }
  });
  return { ok: !errors.length, errors };
}
function currentValues() {
  const values = {};
  state.fields.forEach((f) => {
    if (f.type === 'label') values[f.uid] = Object.prototype.hasOwnProperty.call(runtimeText, f.uid) ? runtimeText[f.uid] : f.label;
    else if (f.type !== 'submit') values[f.uid] = getFieldValue(f);
  });
  return values;
}
function hasEvent(owner, name) {
  const e = owner?.events?.[name];
  return !!e && (e.mode === 'code' ? !!(e.code || '').trim() : e.actions.length > 0);
}
function logLines(lines) {
  const log = byId('testResultLog');
  log.replaceChildren(...lines.map((l) => el('p', { class: 'console-' + l.level, text: l.text })));
}
function requestRun(event, owner) {
  const id = crypto.randomUUID();
  const payload = { id, run: { event, owner, screen: current, values: currentValues(), validity: silentValidity() } };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(Error('The event did not respond. Check the database connection.'));
    }, 20000);
    requests.set(id, (reply) => {
      clearTimeout(timer);
      reply.error ? reject(Error(reply.error)) : resolve(reply.result);
    });
    emit(payload);
  });
}
function applyResult(result) {
  for (const [uid, value] of Object.entries(result.set || {})) {
    const f = state.fields.find((x) => x.uid === uid);
    if (!f) continue;
    if (f.type === 'label') {
      runtimeText[uid] = String(value ?? '');
      const node = document.querySelector('.test-screen-label[data-uid="' + uid + '"]');
      if (node) node.textContent = runtimeText[uid];
    } else {
      state.testValues[f.id] = value;
      const input = byId('test_' + f.id);
      if (input) {
        if (input.type === 'checkbox') input.checked = !!value;
        else input.value = value ?? '';
      }
    }
  }
  if (result.clear) {
    state.testValues = {};
    renderTestForm();
  }
  if (result.showValidation) handleTestSubmit(true);
  logLines(result.log);
  (result.messages || []).forEach((m) => byId('testResultLog').append(el('p', { class: 'console-message', text: m })));
}
let running = false;
let lastInsert = '';
let navigating = false;
function openScreen(id) {
  navigating = true;
  try {
    showScreen(id, true);
  } finally {
    navigating = false;
  }
}
async function fire(event, owner, ownerKey, btn) {
  if (running) return;
  running = true;
  if (btn) btn.disabled = true;
  const signature = current + JSON.stringify(currentValues());
  try {
    if (event === 'on_click' && signature === lastInsert) {
      logLines([{ level: 'info', text: 'These details were already submitted. Change them to submit another record.' }]);
      return;
    }
    const result = await requestRun(event, ownerKey);
    if (result.inserted && result.ok) lastInsert = signature;
    applyResult(result);
    if (result.ok && result.navigate) {
      const log = result.log;
      openScreen(result.navigate);
      logLines(log);
      await runLoad();
    }
  } catch (e) {
    logLines([{ level: 'error', text: e.message }]);
  } finally {
    running = false;
    if (btn) btn.disabled = false;
  }
}
async function runLoad() {
  const screen = screens.find((s) => s.id === current);
  if (!hasEvent(screen, 'on_load')) return;
  const before = Array.from(byId('testResultLog').children);
  const result = await requestRun('on_load', screen.id).catch((e) => ({ ok: false, log: [{ level: 'error', text: e.message }], set: {} }));
  applyResult(result);
  byId('testResultLog').prepend(...before);
  if (result.ok && result.navigate && result.navigate !== current) {
    openScreen(result.navigate);
    await runLoad();
  }
}
runActions = async function (field, btn) {
  if (field && hasEvent(field, 'on_click')) {
    // Review-before-submit verification still comes first: show the review
    // box once the form is valid, and run the event on the confirming press.
    const needsReview = state.fields.some((f) => f.verification === 'reviewBeforeSubmit');
    if (needsReview && !state.reviewConfirmed && silentValidity().ok) {
      showReviewBox();
      logLines([{ level: 'info', text: 'Review your answers, then press the button again to confirm.' }]);
      return;
    }
    await fire('on_click', field.uid, field.uid, btn);
    if (state.reviewConfirmed) {
      state.reviewConfirmed = false;
      const box = byId('reviewBox');
      if (box) box.style.display = 'none';
      const submit = byId('testSubmitBtn');
      if (submit) submit.textContent = field.label || 'Submit';
    }
    return;
  }
  return handleTestSubmit();
};
// Opening Preview starts a fresh simulated app session and runs on_load.
document.querySelector('[data-tab="test"]').addEventListener('click', () => {
  if (navigating) return;
  Object.keys(runtimeText).forEach((k) => delete runtimeText[k]);
  lastInsert = '';
  emit({ previewStart: true });
  renderTestForm();
  queueMicrotask(runLoad);
});
document.addEventListener('change', (e) => {
  const id = e.target?.id?.startsWith('test_') ? e.target.id.slice(5) : null;
  const f = id && state.fields.find((x) => x.id === id);
  if (f && hasEvent(f, 'on_change') && !running) fire('on_change', f.uid, f.uid);
});

/* ---------------------------------------------------------- host messages */
window.addEventListener('message', (event) => {
  if (event.source !== parent || event.data?.lab !== 'itcraft') return;
  const data = event.data;
  if (data.catalog) {
    catalog = Array.isArray(data.catalog) ? data.catalog : [];
    projectDb = data.projectDb || '';
    renderExtras();
  }
  if (data.design && data.init) {
    screens.forEach((s) => s.fields.forEach(ensureIdentity));
    renderExtras();
  }
  if (data.tab) tab(data.tab);
  if (data.select) {
    const target = screens.find((s) => s.fields.some((f) => f.uid === data.select));
    if (target && target.id !== current) showScreen(target.id);
    const f = state.fields.find((x) => x.uid === data.select);
    if (f) selectField(f.id);
  }
});
emit({ catalogRequest: true });
