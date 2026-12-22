// The frame is sandboxed. Only exchange design state with the embedding lab.
const emit = (data) => {
  if (parent !== window) parent.postMessage({ lab: 'forms', ...data }, '*');
};
const byId = (id) => document.getElementById(id);
const tab = (name) =>
  document.querySelector('[data-tab="' + name + '"]').click();
function element(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function button(text, fn, title = text) {
  const b = element('button', text);
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.onclick = fn;
  return b;
}
let screens = [{ id: 'main', name: 'Registration', fields: state.fields }],
  current = 'main',
  last = '',
  past = [],
  future = [],
  ready = parent === window;
function snapshot() {
  const screen = screens.find((s) => s.id === current);
  screen.fields = state.fields;
  screen.device = state.device;
  return JSON.stringify({ screens, current, counters: idCounters });
}
function save() {
  if (!ready) return;
  const now = snapshot();
  if (last !== now) {
    if (last) {
      past.push(last);
      if (past.length > 60) past.shift();
      future = [];
    }
    last = now;
    emit({ design: JSON.parse(now) });
  }
}
let trial = false;
function showScreen(id, preview = false) {
  const next = screens.find((s) => s.id === id);
  if (!next) throw Error('Choose an existing destination screen.');
  current = id;
  state.fields = next.fields;
  state.device = next.device || structuredClone(state.device);
  state.selectedFieldId = null;
  state.phoneSelected = false;
  state.testValues = {};
  state.savedRecords = [];
  renderFieldList();
  renderSettingsPanel();
  applyDeviceChrome();
  renderScreens();
  renderActions();
  tab(preview ? 'test' : 'build');
}
function restore(data) {
  screens = data.screens;
  Object.assign(idCounters, data.counters);
  showScreen(data.current);
  last = snapshot();
}
function undo(from, to) {
  if (!from.length) return;
  to.push(last);
  restore(JSON.parse(from.pop()));
  emit({ design: JSON.parse(last) });
}
function unique(name) {
  return (
    name.trim() &&
    !screens.some((s) => s.name.toLowerCase() === name.trim().toLowerCase())
  );
}
function renderScreens() {
  const host = byId('screens'),
    head = element('h2', 'Screens');
  head.append(
    button('+', () => byId('screenDialog').showModal(), 'Add screen'),
  );
  host.replaceChildren(head);
  screens.forEach((s, i) => {
    const row = element('div', '');
    row.className = 'screenRow';
    const open = button(
      s.name + (i ? '' : ' · Start'),
      () => {
        save();
        showScreen(s.id);
        save();
      },
      s.name,
    );
    open.setAttribute('aria-pressed', s.id === current);
    const more = element('details', '');
    const menu = element('summary', '•••');
    menu.setAttribute('aria-label', 'Manage ' + s.name);
    more.append(menu);
    more.append(
      button('Rename', () => {
        const name = prompt('Screen name', s.name);
        if (name && unique(name)) {
          s.name = name.trim();
          renderScreens();
          renderActions();
          save();
        }
      }),
      button('Duplicate', () => {
        save();
        const copy = structuredClone(s);
        copy.id = crypto.randomUUID();
        copy.name += ' copy';
        while (!unique(copy.name)) copy.name += ' copy';
        screens.push(copy);
        showScreen(copy.id);
        save();
      }),
      button('Delete', () => {
        if (screens.length < 2) return alert('Keep at least one screen.');
        if (confirm('Delete ' + s.name + '?')) {
          screens = screens.filter((x) => x !== s);
          showScreen(
            s === screens.find((x) => x.id === current) ||
              !screens.some((x) => x.id === current)
              ? screens[0].id
              : current,
          );
          save();
        }
      }),
    );
    row.append(open, more);
    host.append(row);
  });
}
byId('screenForm').onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(e.target),
    name = data.get('name').trim();
  if (!unique(name)) return alert('Choose a unique screen name.');
  save();
  const template = data.get('template'),
    id = crypto.randomUUID(),
    fields = [];
  if (template !== 'Blank') {
    fields.push({ ...createField('label'), label: template, y: 44 });
    if (template !== 'Welcome')
      fields.push(
        {
          ...createField('text'),
          label: template === 'Registration' ? 'Name' : 'Username',
          y: 90,
        },
        { ...createField('submit'), y: 180 },
      );
  }
  screens.push({ id, name, fields });
  showScreen(id);
  save();
  e.target.reset();
  byId('screenDialog').close();
};
function renderActions() {
  const host = byId('actions'),
    field = getSelectedField();
  host.replaceChildren();
  if (!field) return;
  if (field.type !== 'submit') {
    if (canStore(field))
      host.append(
        button('Database connection', () => emit({ connections: true })),
      );
    return;
  }
  const kinds = [
    'Validate form',
    'Insert database record',
    'Retrieve record',
    'Navigate to screen',
    'Display message',
    'Clear form',
  ];
  const rows = field.actions || [];
  host.append(
    element('h3', 'Actions'),
    element('small', 'Run in order. Stop on failure.'),
  );
  function change() {
    field.actions = rows;
    renderActions();
    save();
  }
  rows.forEach((a, i) => {
    const row = element('div', '');
    row.className = 'actionRow';
    const pick = element('select', '');
    pick.ariaLabel = 'Action ' + (i + 1);
    kinds.forEach((k) => pick.add(new Option(k, k, false, k === a.kind)));
    pick.onchange = () => {
      rows[i] = { kind: pick.value };
      change();
    };
    row.append(pick);
    if (a.kind === 'Navigate to screen') {
      const target = element('select', '');
      target.ariaLabel = 'Target screen';
      target.add(new Option('Choose screen', ''));
      screens.forEach((s) =>
        target.add(new Option(s.name, s.id, false, s.id === a.target)),
      );
      target.onchange = () => {
        a.target = target.value;
        save();
      };
      row.append(target);
    } else if (a.kind === 'Display message') {
      const text = element('input', '');
      text.placeholder = 'Message';
      text.value = a.target || '';
      text.oninput = () => {
        a.target = text.value;
        save();
      };
      row.append(text);
    } else if (a.kind.includes('record'))
      row.append(
        button('Configure mapping', () => emit({ connections: true })),
      );
    row.append(
      button(
        '↑',
        () => {
          if (i) {
            rows.splice(i - 1, 0, rows.splice(i, 1)[0]);
            change();
          }
        },
        'Move up',
      ),
      button(
        '↓',
        () => {
          if (i + 1 < rows.length) {
            rows.splice(i + 1, 0, rows.splice(i, 1)[0]);
            change();
          }
        },
        'Move down',
      ),
      button('Remove', () => {
        rows.splice(i, 1);
        change();
      }),
    );
    host.append(row);
  });
  host.append(
    button('+ Add action', () => {
      rows.push({ kind: kinds[0] });
      change();
    }),
  );
}
function canStore(f) {
  return (
    !['submit', 'label', 'password', 'confirm'].includes(f.type) &&
    f.verification !== 'doubleEntryLinked' &&
    !/pass(word|code)|confirm|repeat|verify|pin/i.test(f.label)
  );
}
const requests = new Map();
function request(kind) {
  const id = crypto.randomUUID(),
    values = Object.fromEntries(
      state.fields.filter(canStore).map((f) => [f.id, getFieldValue(f)]),
    );
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(Error('Database unavailable. Check the connection.'));
    }, 15000);
    requests.set(id, (reply) => {
      clearTimeout(timer);
      reply.error ? reject(Error(reply.error)) : resolve(reply.result);
    });
    emit({ id, kind, values, screen: current });
  });
}
let pending = false;
async function runActions(field, btn) {
  if (pending) return;
  if (!field?.actions?.length) return handleTestSubmit();
  pending = true;
  btn.disabled = true;
  const log = byId('testResultLog');
  log.textContent = '';
  let valid = false,
    inserted = false;
  try {
    for (const action of field.actions) {
      switch (action.kind) {
        case 'Validate form':
          if (!handleTestSubmit(true)) return;
          valid = true;
          log.textContent = 'Validation passed.';
          break;
        case 'Insert database record':
          if (!valid && !handleTestSubmit(true)) return;
          valid = true;
          log.textContent = 'Saving record…';
          await request('insert');
          inserted = true;
          log.textContent = trial
            ? 'Test insert passed. No record saved.'
            : 'Record inserted.';
          break;
        case 'Retrieve record': {
          const row = await request('retrieve');
          state.testValues = { ...row };
          renderTestForm();
          log.textContent = 'Latest matching record loaded.';
          valid = false;
          break;
        }
        case 'Navigate to screen':
          showScreen(action.target, true);
          log.textContent =
            'Opened ' +
            screens.find((s) => s.id === current).name +
            (trial && inserted
              ? ' · Validation and isolated insert passed. No record saved.'
              : '');
          break;
        case 'Display message':
          log.append(element('p', action.target || ''));
          break;
        case 'Clear form':
          state.testValues = {};
          renderTestForm();
          valid = false;
          break;
      }
    }
  } catch (e) {
    log.textContent = 'Action stopped. ' + e.message;
  } finally {
    btn.disabled = false;
    pending = false;
  }
}
function testField({ field, value, other }) {
  const control = state.fields.find((f) => f.id === field);
  if (!control) return 'Field unavailable';
  const { errorMessage } = validateSingleField(control, value);
  if (errorMessage) return errorMessage;
  if (
    control.verification === 'doubleEntryLinked' &&
    (!control.verificationTargetId || !value || value !== other)
  )
    return 'Values do not match';
  if (
    control.verification === 'manualCheck' &&
    (!control.manualVerificationValue ||
      value !== control.manualVerificationValue)
  )
    return 'Does not match original source';
  return 'Accepted';
}
window.addEventListener('message', (event) => {
  if (event.source !== parent || event.data?.lab !== 'itcraft') return;
  const data = event.data;
  if (data.init) {
    if (data.design) restore(data.design);
    trial = !!data.trial;
    if (trial) {
      document.body.classList.add('trial');
      tab('test');
    }
    ready = true;
    save();
  }
  if (data.theme) document.documentElement.dataset.theme = data.theme;
  if (data.tint) document.documentElement.dataset.tint = data.tint;
  if (data.test) emit({ testResult: testField(data.test), index: data.index });
  if (data.id && requests.has(data.id)) {
    requests.get(data.id)(data);
    requests.delete(data.id);
  }
});
// Undo and Redo are hidden for this release. The history stack is kept so
// they can be restored by adding the two buttons back to the tab bar.
void undo;
document.querySelectorAll('.tool-item').forEach((tool) => {
  tool.tabIndex = 0;
  tool.setAttribute('role', 'button');
  tool.onclick = () => {
    const field = createField(tool.dataset.type);
    field.y = Math.min(
      Math.max(0, dropZone.clientHeight - field.height),
      Math.max(44, ...state.fields.map((f) => f.y + f.height + 5)),
    );
    state.fields.push(field);
    selectField(field.id);
    save();
  };
  tool.onkeydown = (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      tool.click();
    }
  };
});
byId('mobile').onclick = (e) => {
  if (e.target.dataset.pane) document.body.dataset.pane = e.target.dataset.pane;
};
document.body.dataset.pane = 'Preview';
for (const name of ['input', 'change', 'click', 'drop', 'mouseup', 'pointerup'])
  document.addEventListener(name, () => queueMicrotask(save));
renderScreens();
emit({ ready: true });
// Inline handlers are not allowed by this page's security policy.
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
