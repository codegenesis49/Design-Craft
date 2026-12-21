/* =========================================================================
   FORMCRAFT STUDIO
   -------------------------------------------------------------------------
   1. APP STATE
   2. TAB NAVIGATION
   3. DEVICE SETTINGS (phone frame chrome)
   4. FIELD FACTORY
   5. DRAG AND DROP (BUILD)
   6. RENDERING THE BUILDER
   7. SETTINGS ACCORDION (Field / Formatting / Validation / Device)
   8. TEST MODE
   9. VALIDATION ENGINE (student-friendly rule builder -> real checks)
   10. TECHNICAL TESTING TABLE
   11. USER TESTING CHECKLIST
   12. SUMMARY REPORT
   13. UTILITIES
   ========================================================================= */


/* =========================================================================
   1. APP STATE
   ========================================================================= */
const state = {
  fields: [],
  selectedFieldId: null,
  phoneSelected: false,
  buildViewMode: "design",
  reviewConfirmed: false,
  savedUserTest: null,
  testValues: {},
  savedRecords: [],

  // Which accordion sections are open in the right-hand settings panel
  panelsOpen: { field: true, formatting: false, validation: true, device: false },

  device: {
    os: "ios",
    sizePreset: "medium",
    customWidth: 375,
    customHeight: 667,
    screenBgColor: "#fbfcfd",
    statusBar: { show: true, battery: 82, wifi: true, time: "9:41" }
  }
};

/* Per-type counters used to generate readable, unique component IDs
   (label_1, txt_1, password_1, date_1, btn_1, dropdown_1...) instead of
   an opaque internal counter. */
const idCounters = {};

/* Human-readable ID prefix for each tool - shown to students as the
   "Component ID" in Field Settings, and used as the field's real id. */
const ID_PREFIX = {
  label: "label",
  text: "txt",
  password: "password",
  date: "date",
  tel: "phone",
  select: "dropdown",
  checkbox: "checkbox",
  radio: "radio",
  textarea: "textarea",
  mask: "mask",
  confirm: "confirm",
  submit: "btn"
};

/* Human-friendly names + short tags shown on each field block.
   "label" is a display-only element - it has no data type or validation.
   There is no separate "number" tool - a normal text box is used for
   numbers, and the DATA TYPE decides how it behaves. */
const TOOL_META = {
  label:    { label: "New label text",        tag: "LABEL",   dataType: null        },
  text:     { label: "New text field",        tag: "TEXT",    dataType: "String"    },
  email:    { label: "New email field",       tag: "EMAIL",   dataType: "String"    },
  password: { label: "New password field",    tag: "PWD",     dataType: "String"    },
  date:     { label: "New date field",        tag: "DATE",    dataType: "Date"      },
  tel:      { label: "New phone field",       tag: "PHONE",   dataType: "String"    },
  select:   { label: "New dropdown list",     tag: "SELECT",  dataType: "String"    },
  checkbox: { label: "New checkbox",          tag: "CHECK",   dataType: "Boolean"   },
  radio:    { label: "New radio buttons",     tag: "RADIO",   dataType: "String"    },
  textarea: { label: "New text area",         tag: "AREA",    dataType: "String"    },
  mask:     { label: "New masked field",      tag: "MASK",    dataType: "String"    },
  confirm:  { label: "I agree to the terms",  tag: "CONFIRM", dataType: "Boolean"   },
  submit:   { label: "Submit",                tag: "BUTTON",  dataType: null        }
};

const CURRENCY_SYMBOLS = { GBP: "£", USD: "$", EUR: "€", NGN: "₦" };

const SIZE_PRESETS = {
  small:  { width: 320, height: 568 },
  medium: { width: 375, height: 667 },
  large:  { width: 414, height: 896 }
};

/* Default width/height (in px) each tool starts at when first dropped on
   the canvas. Students can resize freely from here using the resize
   handle or the Width/Height boxes in Formatting Settings. */
const DEFAULT_SIZE = {
  label:    { width: 180, height: 26  },
  text:     { width: 260, height: 64  },
  password: { width: 260, height: 64  },
  date:     { width: 260, height: 64  },
  tel:      { width: 260, height: 64  },
  select:   { width: 260, height: 64  },
  checkbox: { width: 260, height: 50  },
  radio:    { width: 260, height: 90  },
  textarea: { width: 260, height: 110 },
  mask:     { width: 260, height: 64  },
  confirm:  { width: 260, height: 50  },
  submit:   { width: 200, height: 46  }
};
const MIN_WIDTH = 60;
const MIN_HEIGHT = 26;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/* Preset input-mask patterns, written in our own mask language:
   0 = any digit, A = any letter, X = any required character, anything else is literal */
const MASK_PRESETS = {
  ukPostcode: "AA00 0AA",
  cardNumber: "0000-0000-0000-0000",
  schoolId:   "STU-0000",
  phone:      "00000 000000",
  customDate: "0000/0000/00"
};

const OCR_VALIDATION_NAMES = {
  presence: "Presence check",
  typeCheck: "Data type check",
  rangeCheck: "Range check",
  lengthCheck: "Length check",
  formatCheck: "Format check",
  lookupCheck: "Lookup check",
  inputMask: "Input mask"
};

function getActiveValidationNames(field) {
  if (!field || !field.validations) return [];
  const v = field.validations;
  const names = [];
  if (v.presence) names.push(OCR_VALIDATION_NAMES.presence);
  if (v.typeCheck) names.push(OCR_VALIDATION_NAMES.typeCheck);
  if (v.rangeCheck && v.rangeCheck.enabled) names.push(OCR_VALIDATION_NAMES.rangeCheck);
  if (v.lengthCheck && v.lengthCheck.enabled) names.push(OCR_VALIDATION_NAMES.lengthCheck);
  if (v.formatCheck && v.formatCheck.enabled && v.formatCheck.format !== "none") names.push(OCR_VALIDATION_NAMES.formatCheck);
  if (v.lookupCheck && v.lookupCheck.enabled) names.push(OCR_VALIDATION_NAMES.lookupCheck);
  if (v.inputMask && v.inputMask.enabled && v.inputMask.pattern !== "none") names.push(OCR_VALIDATION_NAMES.inputMask);
  return names;
}

function getVerificationDisplayName(field) {
  if (!field || !field.verification || field.verification === "none") return "";
  if (field.verification === "doubleEntryLinked") return "Double entry";
  if (field.verification === "manualCheck") return "Manual checking";
  if (field.verification === "reviewBeforeSubmit") return "Review before submit";
  return "Verification";
}

function getMaskDisplayPattern(field) {
  const mask = getMaskPattern(field);
  if (!mask) return "";
  // Show the structure clearly in Design/Preview mode. OCR calls this an input mask,
  // so the visible placeholder should make the required structure obvious.
  return mask.replace(/[09]/g, "0").replace(/A/g, "A").replace(/[X*]/g, "X");
}

function getMaskExample(mask) {
  if (!mask) return "Choose or enter a mask";
  let digit = 1;
  let letterCode = 65;
  let out = "";
  for (const ch of mask) {
    if (ch === "0" || ch === "9") { out += String(digit % 10); digit++; }
    else if (ch === "A") { out += String.fromCharCode(letterCode); letterCode = letterCode === 90 ? 65 : letterCode + 1; }
    else if (ch === "X" || ch === "*") out += "X";
    else out += ch;
  }
  return out;
}

function updateMaskPreviewBox() {
  const box = document.getElementById("maskPreviewText");
  if (!box) return;
  const field = getSelectedField();
  if (!field || !field.validations || !field.validations.inputMask || !field.validations.inputMask.enabled) {
    box.textContent = "Enable Input mask to preview the structure";
    return;
  }
  const mask = getMaskPattern(field);
  if (!mask) {
    box.textContent = "Choose or enter a mask";
    return;
  }
  box.textContent = `${getMaskDisplayPattern(field)}  →  Example: ${getMaskExample(mask)}`;
}

function getFormInputFields(excludeId = null) {
  return state.fields.filter(f => ["text", "password", "textarea"].includes(f.type) && f.id !== excludeId);
}



/* =========================================================================
   2. TAB NAVIGATION
   ========================================================================= */
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("tab-" + btn.dataset.tab).classList.add("active");

    if (btn.dataset.tab === "test") renderTestForm();
    if (btn.dataset.tab === "summary") renderSummary();
  });
});


function setBuildViewMode(mode) {
  state.buildViewMode = mode === "preview" ? "preview" : "design";
  document.getElementById("designModeBtn")?.classList.toggle("active", state.buildViewMode === "design");
  document.getElementById("previewModeBtn")?.classList.toggle("active", state.buildViewMode === "preview");
  document.getElementById("dropZone")?.classList.toggle("preview-mode", state.buildViewMode === "preview");
  if (state.buildViewMode === "preview") {
    state.selectedFieldId = null;
    state.phoneSelected = false;
    updatePhoneSelection();
    renderSettingsPanel();
  }
  renderFieldList();
}

document.getElementById("designModeBtn")?.addEventListener("click", () => setBuildViewMode("design"));
document.getElementById("previewModeBtn")?.addEventListener("click", () => setBuildViewMode("preview"));


/* =========================================================================
   3. DEVICE SETTINGS (phone frame: OS, screen size, status bar)
   Lives inside the settings accordion but affects EVERY ".phone" element,
   so both the Build preview and the Test Mode preview stay in sync.
   ========================================================================= */
function getDeviceSize() {
  if (state.device.sizePreset === "custom") {
    return {
      width: Number(state.device.customWidth) || 375,
      height: Number(state.device.customHeight) || 667
    };
  }
  return SIZE_PRESETS[state.device.sizePreset] || SIZE_PRESETS.medium;
}

function applyDeviceChrome() {
  const size = getDeviceSize();
  document.getElementById("deviceWidthDisplay").textContent = size.width;
  document.getElementById("deviceHeightDisplay").textContent = size.height;

  document.querySelectorAll(".phone").forEach(phoneEl => {
    phoneEl.style.width = size.width + "px";
    phoneEl.style.maxWidth = size.width + "px";
    phoneEl.classList.toggle("os-ios", state.device.os === "ios");
    phoneEl.classList.toggle("os-android", state.device.os === "android");

    const screenEl = phoneEl.querySelector(".phone-screen");
    if (!screenEl) return;
    const screenHeight = Math.max(280, size.height - 90);
    screenEl.style.height = screenHeight + "px";
    screenEl.style.maxHeight = screenHeight + "px";
    screenEl.style.backgroundColor = state.device.screenBgColor;

    const existingBar = screenEl.querySelector(".status-bar");
    if (existingBar) existingBar.remove();

    if (state.device.statusBar.show) {
      const bar = document.createElement("div");
      bar.className = "status-bar";
      bar.innerHTML = `
        <span class="sb-time">${escapeHtml(state.device.statusBar.time)}</span>
        <span class="sb-icons">
          <span>${state.device.statusBar.wifi ? "📶" : "✈️"}</span>
          <span>🔋 ${escapeHtml(String(state.device.statusBar.battery))}%</span>
        </span>`;
      screenEl.insertBefore(bar, screenEl.firstChild);
    }
  });
}


function updatePhoneSelection() {
  const phone = document.getElementById("buildPhone");
  if (!phone) return;
  phone.classList.toggle("phone-selected", !!state.phoneSelected);
}

function setCustomDeviceSize(width, height) {
  const w = clamp(Math.round(width), 240, 700);
  const h = clamp(Math.round(height), 400, 1100);
  state.device.sizePreset = "custom";
  state.device.customWidth = w;
  state.device.customHeight = h;

  const deviceSize = document.getElementById("deviceSize");
  const customWidth = document.getElementById("deviceCustomWidth");
  const customHeight = document.getElementById("deviceCustomHeight");
  if (deviceSize) deviceSize.value = "custom";
  if (customWidth) customWidth.value = w;
  if (customHeight) customHeight.value = h;
  document.getElementById("wrapCustomWidth")?.classList.remove("wrap-hidden");
  document.getElementById("wrapCustomHeight")?.classList.remove("wrap-hidden");
  applyDeviceChrome();
  updatePhoneSelection();
}

function startPhoneResize(e, direction) {
  e.preventDefault();
  e.stopPropagation();
  state.phoneSelected = true;
  updatePhoneSelection();

  const startX = e.clientX;
  const startY = e.clientY;
  const start = getDeviceSize();

  function onMove(ev) {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    let width = start.width;
    let height = start.height;

    if (direction.includes("e")) width = start.width + dx;
    if (direction.includes("w")) width = start.width - dx;
    if (direction.includes("s")) height = start.height + dy;
    if (direction.includes("n")) height = start.height - dy;

    setCustomDeviceSize(width, height);
  }

  function onUp() {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
  }

  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

function wirePhoneResize() {
  const buildPhone = document.getElementById("buildPhone");
  if (!buildPhone) return;

  buildPhone.addEventListener("mousedown", e => {
    if (e.target.closest(".field-block") || e.target.closest(".phone-resize-handle")) return;
    state.phoneSelected = true;
    updatePhoneSelection();
  });

  document.querySelectorAll("#buildPhone .phone-resize-handle").forEach(handle => {
    handle.addEventListener("mousedown", e => startPhoneResize(e, handle.dataset.dir || "se"));
  });
}

document.getElementById("deviceOS").addEventListener("change", e => {
  state.device.os = e.target.value;
  applyDeviceChrome();
});
document.getElementById("deviceSize").addEventListener("change", e => {
  state.device.sizePreset = e.target.value;
  const isCustom = e.target.value === "custom";
  document.getElementById("wrapCustomWidth").classList.toggle("wrap-hidden", !isCustom);
  document.getElementById("wrapCustomHeight").classList.toggle("wrap-hidden", !isCustom);
  applyDeviceChrome();
});
document.getElementById("deviceCustomWidth").addEventListener("input", e => {
  state.device.customWidth = e.target.value;
  applyDeviceChrome();
});
document.getElementById("deviceCustomHeight").addEventListener("input", e => {
  state.device.customHeight = e.target.value;
  applyDeviceChrome();
});
document.getElementById("sbShow").addEventListener("change", e => {
  state.device.statusBar.show = e.target.checked;
  applyDeviceChrome();
});
document.getElementById("sbBattery").addEventListener("input", e => {
  state.device.statusBar.battery = e.target.value;
  applyDeviceChrome();
});
document.getElementById("sbWifi").addEventListener("change", e => {
  state.device.statusBar.wifi = e.target.checked;
  applyDeviceChrome();
});
document.getElementById("sbTime").addEventListener("input", e => {
  state.device.statusBar.time = e.target.value;
  applyDeviceChrome();
});
document.getElementById("deviceScreenBg").addEventListener("input", e => {
  state.device.screenBgColor = e.target.value;
  applyDeviceChrome();
});


/* =========================================================================
   4. FIELD FACTORY
   Every field carries its own "validations" object - this is the single
   source of truth the Validation Settings UI reads from and writes to,
   and the ONLY thing the validation engine looks at when testing the form.
   ========================================================================= */
function createField(type) {
  const meta = TOOL_META[type];
  const prefix = ID_PREFIX[type] || type;
  idCounters[prefix] = (idCounters[prefix] || 0) + 1;
  const componentId = `${prefix}_${idCounters[prefix]}`;
  const isButtonType = type === "submit";
  const size = DEFAULT_SIZE[type] || { width: 260, height: 60 };

  return {
    id: componentId,               // e.g. "label_1", "txt_1", "btn_1" - shown as the Component ID
    type: type,
    label: meta.label,
    placeholder: "",
    dataType: meta.dataType,
    currency: "GBP",
    options: (type === "select" || type === "radio") ? ["Option 1", "Option 2"] : [],
    verification: "none",
    verificationTargetId: "",
    manualVerificationValue: "",

    // Free-form position and size on the phone screen. Defaults are
    // overwritten with the actual drop position as soon as the student
    // drags the tool onto the canvas (see the "drop" handler below).
    x: 16,
    y: 16,
    width: size.width,
    height: size.height,

    // The student-configured validation rules for this field.
    // The engine in section 9 reads exactly this shape.
    validations: {
      presence: type === "confirm",   // confirmation checkboxes default to required
      typeCheck: false,
      rangeCheck: { enabled: false, min: "", max: "" },
      lengthCheck: { enabled: false, min: "", max: "" },
      formatCheck: { enabled: false, format: "none", customPattern: "" },
      lookupCheck: { enabled: false, allowedValues: "" },
      inputMask: { enabled: false, pattern: "none", customPattern: "" }
    },

    // Visual formatting, edited on the "Formatting" accordion section.
    // Buttons default to a solid amber "call to action" look rather than
    // the plain white/grey field defaults - otherwise a freshly-dropped
    // Submit button would render with a white background and thin grey
    // border, indistinguishable from a plain field container.
    style: isButtonType
      ? {
          fontFamily: "system",
          fontSize: 15,
          fontColor: "#0a3a3d",
          bgColor: "#e8a33d",
          borderColor: "#e8a33d",
          borderRadius: 8,
          align: "center"
        }
      : {
          fontFamily: "system",
          fontSize: 14,
          fontColor: "#1b2430",
          bgColor: "#ffffff",
          borderColor: "#d7dee3",
          borderRadius: 6,
          align: "left"
        }
  };
}


/* =========================================================================
   5. DRAG AND DROP (BUILD MODE)
   ========================================================================= */
const dropZone = document.getElementById("dropZone");

document.querySelectorAll(".tool-item").forEach(tool => {
  tool.addEventListener("dragstart", e => {
    e.dataTransfer.setData("text/plain", tool.dataset.type);
    tool.classList.add("dragging");
  });
  tool.addEventListener("dragend", () => tool.classList.remove("dragging"));
});

dropZone.addEventListener("dragover", e => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));

dropZone.addEventListener("drop", e => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const type = e.dataTransfer.getData("text/plain");
  if (!type) return;

  const newField = createField(type);

  // Place the component centred under the cursor, clamped so it always
  // stays fully inside the phone screen boundary.
  const rect = dropZone.getBoundingClientRect();
  const rawX = e.clientX - rect.left - newField.width / 2;
  const rawY = e.clientY - rect.top - newField.height / 2;
  const maxX = Math.max(0, dropZone.clientWidth - newField.width);
  const maxY = Math.max(0, dropZone.clientHeight - newField.height);
  newField.x = clamp(rawX, 0, maxX);
  newField.y = clamp(rawY, 0, maxY);

  state.fields.push(newField);
  selectField(newField.id);
  renderFieldList();
});

// Clicking empty space on the phone deselects components and selects the
// phone/page itself. This reveals the phone resize edges while keeping the
// right panel focused on global Page/Device Settings.
dropZone.addEventListener("mousedown", e => {
  if (e.target.closest(".field-block")) return;
  state.selectedFieldId = null;
  state.phoneSelected = true;
  updatePhoneSelection();
  renderFieldList();
  renderSettingsPanel();
});


/* =========================================================================
   6. RENDERING THE BUILDER (phone preview in BUILD mode)
   ========================================================================= */
function renderFieldList() {
  const listEl = document.getElementById("fieldList");
  const emptyMsg = document.getElementById("emptyMsg");
  dropZone.classList.toggle("preview-mode", state.buildViewMode === "preview");
  listEl.innerHTML = "";

  emptyMsg.style.display = state.fields.length === 0 ? "block" : "none";

  state.fields.forEach(field => {
    const block = document.createElement("div");
    block.className = "field-block" + (field.id === state.selectedFieldId ? " selected" : "");
    block.dataset.id = field.id;
    block.dataset.type = field.type;
    block.dataset.type = field.type;

    // Free-form position and size, instead of a stacked flow layout
    block.style.position = "absolute";
    block.style.left = field.x + "px";
    block.style.top = field.y + "px";
    block.style.width = field.width + "px";
    block.style.height = field.height + "px";

    // Labels and buttons render their own real text/button content below,
    // so a separate caption row would just duplicate it. Every other
    // control gets a caption above it, like a real app form - but never
    // a builder-only "TEXT"/"EMAIL"/etc type badge, which is metadata
    // that has no place on the app screen itself.
    if (field.type !== "label" && field.type !== "submit") {
      const labelRow = document.createElement("div");
      labelRow.className = "fb-label";
      labelRow.innerHTML =
        `<span>${escapeHtml(field.label)}</span>` +
        (field.validations && field.validations.presence ? '<span class="fb-required">*</span>' : "");
      block.appendChild(labelRow);
    }

    if (field.type === "label") {
      // Real <label> element - text only, never behaves as an input
      const lbl = document.createElement("label");
      lbl.className = "fb-preview-label";
      lbl.textContent = field.label || "Label text";
      applyFieldStyle(lbl, field);
      block.appendChild(lbl);
    } else if (field.type === "submit") {
      // Real <button> element. type="button" (not "submit") and no click
      // handler here means it can never actually submit anything while
      // students are designing - it's just a selectable, styleable object.
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "fb-submit-btn";
      btn.textContent = field.label || "Submit";
      applyFieldStyle(btn, field);
      block.appendChild(btn);
    } else if (field.type === "textarea") {
      const ta = document.createElement("div");
      ta.className = "fb-preview-input";
      ta.style.height = "40px";
      ta.textContent = field.placeholder || "Multi-line text...";
      applyFieldStyle(ta, field);
      block.appendChild(ta);
    } else if (field.type === "select") {
      // Render dropdown as a real <select> preview so students can see
      // the options they typed in Field Settings. It is disabled here
      // because Build/Preview mode is for design, not data entry.
      const sel = document.createElement("select");
      sel.className = "fb-preview-select";
      sel.disabled = true;
      const options = field.options && field.options.length ? field.options : ["Option 1", "Option 2"];
      options.forEach(opt => {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        sel.appendChild(o);
      });
      applyFieldStyle(sel, field);
      block.appendChild(sel);
    } else if (field.type === "checkbox" || field.type === "confirm") {
      const cb = document.createElement("div");
      cb.className = "fb-preview-input";
      cb.textContent = "☐ " + (field.placeholder || "checkbox");
      applyFieldStyle(cb, field);
      block.appendChild(cb);
    } else if (field.type === "radio") {
      const rd = document.createElement("div");
      rd.className = "fb-preview-input";
      rd.textContent = field.options.map(o => "○ " + o).join("   ") || "No options set";
      applyFieldStyle(rd, field);
      block.appendChild(rd);
    } else {
      const inp = document.createElement("input");
      inp.className = "fb-preview-input";
      inp.type = field.type === "password" ? "password" : "text";
      inp.disabled = true;
      const prefix = field.dataType === "Currency" ? CURRENCY_SYMBOLS[field.currency] + " " : "";
      const maskPlaceholder = getMaskDisplayPattern(field);
      inp.placeholder = maskPlaceholder || field.placeholder || `${prefix}(${field.dataType} value)`;
      applyFieldStyle(inp, field);
      block.appendChild(inp);
    }

    const activeValidationNames = getActiveValidationNames(field);
    if (!["label", "submit"].includes(field.type) && activeValidationNames.length) {
      const tags = document.createElement("div");
      tags.className = "fb-validation-tags";
      tags.textContent = activeValidationNames.join(" • ");
      block.appendChild(tags);
    }

    const verificationName = getVerificationDisplayName(field);
    if (!["label", "submit"].includes(field.type) && verificationName) {
      const vtag = document.createElement("div");
      vtag.className = "fb-verification-tags";
      vtag.textContent = verificationName;
      block.appendChild(vtag);
    }

    // Only a delete button remains - reordering is now done by dragging
    // components to wherever they should be, not by moving them up/down
    // a list. The control fades in on hover or when selected.
    if (state.buildViewMode === "design") {
      const controls = document.createElement("div");
      controls.className = "fb-controls";
      controls.innerHTML = `<button type="button" data-action="del" title="Delete">🗑</button>`;
      block.appendChild(controls);
      controls.querySelector('[data-action="del"]').addEventListener("click", (e) => {
        e.stopPropagation();
        deleteField(field.id);
      });

      // A resize handle only appears on the currently selected component
      if (field.id === state.selectedFieldId) {
        const resizeHandle = document.createElement("div");
        resizeHandle.className = "resize-handle";
        resizeHandle.title = "Drag to resize";
        resizeHandle.addEventListener("mousedown", (e) => startFieldResize(e, field, block));
        block.appendChild(resizeHandle);
      }

      // Click to select; press-and-drag to reposition anywhere on the
      // phone screen. A small movement threshold tells the two apart.
      block.addEventListener("mousedown", (e) => startFieldDrag(e, field, block));
    }

    listEl.appendChild(block);
  });

  refreshFieldNamesList();
  applyDeviceChrome();
}

/* Press-and-drag to move a component around the phone screen. Selection
   happens immediately on mousedown (without a full re-render, so the
   element reference used for the rest of the drag stays valid); the field
   list is only fully re-rendered once, when the gesture ends. */
function startFieldDrag(e, field, block) {
  if (e.target.closest(".fb-controls") || e.target.closest(".resize-handle")) return;
  e.preventDefault();
  e.stopPropagation();

  state.selectedFieldId = field.id;
  state.phoneSelected = false;
  updatePhoneSelection();
  document.querySelectorAll(".field-block").forEach(b => b.classList.toggle("selected", b.dataset.id === field.id));
  renderSettingsPanel();

  const screenEl = document.getElementById("dropZone");
  const startClientX = e.clientX;
  const startClientY = e.clientY;
  const origX = field.x;
  const origY = field.y;
  let moved = false;

  function onMouseMove(e2) {
    const dx = e2.clientX - startClientX;
    const dy = e2.clientY - startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
    if (!moved) return;

    const maxX = Math.max(0, screenEl.clientWidth - field.width);
    const maxY = Math.max(0, screenEl.clientHeight - field.height);
    field.x = clamp(origX + dx, 0, maxX);
    field.y = clamp(origY + dy, 0, maxY);
    block.style.left = field.x + "px";
    block.style.top = field.y + "px";
  }

  function onMouseUp() {
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    renderFieldList();
    renderSettingsPanel();
  }

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onMouseUp);
}

/* Press-and-drag the resize handle at the bottom-right of the selected
   component to change its width/height. */
function startFieldResize(e, field, block) {
  e.preventDefault();
  e.stopPropagation(); // don't also start a move-drag on the parent block

  const screenEl = document.getElementById("dropZone");
  const startClientX = e.clientX;
  const startClientY = e.clientY;
  const origWidth = field.width;
  const origHeight = field.height;

  function onMouseMove(e2) {
    const dx = e2.clientX - startClientX;
    const dy = e2.clientY - startClientY;
    const maxWidth = Math.max(MIN_WIDTH, screenEl.clientWidth - field.x);
    const maxHeight = Math.max(MIN_HEIGHT, screenEl.clientHeight - field.y);
    field.width = clamp(origWidth + dx, MIN_WIDTH, maxWidth);
    field.height = clamp(origHeight + dy, MIN_HEIGHT, maxHeight);
    block.style.width = field.width + "px";
    block.style.height = field.height + "px";
  }

  function onMouseUp() {
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    renderFieldList();
    renderSettingsPanel();
  }

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onMouseUp);
}

function deleteField(id) {
  state.fields = state.fields.filter(f => f.id !== id);
  if (state.selectedFieldId === id) state.selectedFieldId = null;
  renderFieldList();
  renderSettingsPanel();
}


/* =========================================================================
   7. SETTINGS ACCORDION (Field Settings / Formatting / Validation / Device)
   Each section can be expanded (−) or collapsed (+) independently. Device
   Settings works with no field selected; the other three need a field.
   ========================================================================= */
function updateAccordionUI() {
  Object.keys(state.panelsOpen).forEach(section => {
    const body = document.getElementById("body-" + section);
    const toggle = document.getElementById("toggle-" + section);
    if (!body || !toggle) return;
    const open = state.panelsOpen[section];
    body.classList.toggle("collapsed", !open);
    toggle.textContent = open ? "−" : "+";
  });
}

document.querySelectorAll(".accordion-header").forEach(btn => {
  btn.addEventListener("click", () => {
    const section = btn.dataset.section;
    state.panelsOpen[section] = !state.panelsOpen[section];
    updateAccordionUI();
  });
});

function selectField(id) {
  state.selectedFieldId = id;
  state.phoneSelected = false;
  updatePhoneSelection();

  // Keep component settings visible when a component is selected. This
  // makes editing dropdown/radio options obvious for students.
  state.panelsOpen.field = true;
  updateAccordionUI();

  renderFieldList();
  renderSettingsPanel();
}

function getSelectedField() {
  return state.fields.find(f => f.id === state.selectedFieldId) || null;
}

function renderSettingsPanel() {
  const field = getSelectedField();

  const noSelField = document.getElementById("noSelectionField");
  const noSelFmt = document.getElementById("noSelectionFormatting");
  const noSelVal = document.getElementById("noSelectionValidation");
  const notApplicableVal = document.getElementById("notApplicableValidation");
  const settingsForm = document.getElementById("settingsForm");
  const formattingForm = document.getElementById("formattingForm");
  const validationForm = document.getElementById("validationForm");
  const labelHint = document.getElementById("labelHint");
  const submitHint = document.getElementById("submitHint");
  const deleteBtn = document.getElementById("deleteFieldBtn");

  if (!field) {
    noSelField.classList.remove("hidden");
    noSelFmt.classList.remove("hidden");
    noSelVal.classList.remove("hidden");
    notApplicableVal.classList.add("hidden");
    settingsForm.classList.add("hidden");
    formattingForm.classList.add("hidden");
    validationForm.classList.add("hidden");
    labelHint.classList.add("hidden");
    submitHint.classList.add("hidden");
    deleteBtn.classList.add("hidden");
    return;
  }

  deleteBtn.classList.remove("hidden");
  const isSubmit = field.type === "submit";
  const isLabelTool = field.type === "label";
  const isChoice = field.type === "select" || field.type === "radio";
  const isBoolean = field.type === "checkbox" || field.type === "confirm";

  /* ---- FIELD SETTINGS ----
     The form stays visible for every field type, including Submit -
     that's what lets the "Field label" box double as the button's text.
     Type-specific extras (placeholder, data type, options...) are hidden
     per-type further down via the show() helper. */
  noSelField.classList.add("hidden");
  settingsForm.classList.remove("hidden");
  submitHint.classList.toggle("hidden", !isSubmit);
  labelHint.classList.toggle("hidden", !isLabelTool);

  document.getElementById("setComponentId").value = field.id;
  document.getElementById("setLabel").value = field.label;
  document.getElementById("setPlaceholder").value = field.placeholder;
  document.getElementById("setDataType").value = field.dataType || "String";
  document.getElementById("setCurrency").value = field.currency || "GBP";
  document.getElementById("setOptions").value = field.options.join("\n");
  document.getElementById("setVerification").value = field.verification || "none";
  refreshVerificationTargetOptions(field);
  document.getElementById("setVerificationTarget").value = field.verificationTargetId || "";
  document.getElementById("setManualVerificationValue").value = field.manualVerificationValue || "";

  const show = (elId, condition) => document.getElementById(elId).classList.toggle("wrap-hidden", !condition);
  show("wrapPlaceholder", !isSubmit && !isLabelTool && !isChoice && !isBoolean);
  show("wrapDataType", !isSubmit && !isLabelTool);
  show("wrapCurrency", !isSubmit && !isLabelTool && field.dataType === "Currency");
  show("wrapOptions", isChoice);
  show("wrapVerification", !isSubmit && !isLabelTool);
  show("wrapVerificationTarget", !isSubmit && !isLabelTool && field.verification === "doubleEntryLinked");
  show("wrapManualVerificationValue", !isSubmit && !isLabelTool && field.verification === "manualCheck");

  /* ---- FORMATTING (available for every field, including labels) ----
     Labels are text-only, so border colour/radius are hidden for them
     (a label must never show a border) - but background colour, font,
     size, alignment and size (width/height) all still apply. */
  noSelFmt.classList.add("hidden");
  formattingForm.classList.remove("hidden");
  document.getElementById("fmtFontFamily").value = field.style.fontFamily;
  document.getElementById("fmtFontSize").value = field.style.fontSize;
  document.getElementById("fmtFontColor").value = field.style.fontColor;
  document.getElementById("fmtBgColor").value = field.style.bgColor;
  document.getElementById("fmtBorderColor").value = field.style.borderColor;
  document.getElementById("fmtBorderRadius").value = field.style.borderRadius;
  document.getElementById("fmtAlign").value = field.style.align;
  document.getElementById("fmtWidth").value = field.width;
  document.getElementById("fmtHeight").value = field.height;
  show("wrapFmtBg", true);
  show("wrapFmtBorderColor", !isLabelTool);
  show("wrapFmtBorderRadius", !isLabelTool);

  /* ---- VALIDATION SETTINGS (not applicable to labels/submit) ---- */
  noSelVal.classList.add("hidden");
  const validationApplies = !isSubmit && !isLabelTool;
  validationForm.classList.toggle("hidden", !validationApplies);
  notApplicableVal.classList.toggle("hidden", validationApplies);
  if (validationApplies) fillValidationForm(field);
}

function refreshVerificationTargetOptions(field) {
  const select = document.getElementById("setVerificationTarget");
  if (!select) return;
  const choices = getFormInputFields(field ? field.id : null);
  select.innerHTML = '<option value="">-- choose a text box --</option>' + choices.map(f =>
    `<option value="${escapeHtml(f.id)}">${escapeHtml(f.label || f.id)} (${escapeHtml(f.id)})</option>`
  ).join("");
}

/* Every basic Field Settings input writes straight back into the field */
function bindSetting(elId, prop, transform) {
  document.getElementById(elId).addEventListener("input", () => {
    const field = getSelectedField();
    if (!field) return;
    const el = document.getElementById(elId);
    const raw = el.type === "checkbox" ? el.checked : el.value;
    field[prop] = transform ? transform(raw) : raw;
    renderFieldList();
  });
}
bindSetting("setLabel", "label");
bindSetting("setPlaceholder", "placeholder");
bindSetting("setDataType", "dataType");
bindSetting("setCurrency", "currency");
bindSetting("setVerification", "verification");
document.getElementById("setVerification").addEventListener("change", () => {
  const field = getSelectedField();
  if (!field) return;
  if (field.verification !== "doubleEntryLinked") field.verificationTargetId = "";
  if (field.verification !== "manualCheck") field.manualVerificationValue = "";
  renderSettingsPanel();
});
document.getElementById("setVerificationTarget").addEventListener("change", () => {
  const field = getSelectedField();
  if (!field) return;
  field.verificationTargetId = document.getElementById("setVerificationTarget").value;
  renderFieldList();
});
document.getElementById("setManualVerificationValue").addEventListener("input", () => {
  const field = getSelectedField();
  if (!field) return;
  field.manualVerificationValue = document.getElementById("setManualVerificationValue").value;
  renderFieldList();
});
// Dropdown/radio options are stored as an array. Students type one option per line.
document.getElementById("setOptions").addEventListener("input", () => {
  const field = getSelectedField();
  if (!field) return;
  field.options = document.getElementById("setOptions").value
    .split("\n")
    .map(s => s.trim())
    .filter(Boolean);
  renderFieldList();
});
document.getElementById("setOptions").addEventListener("change", () => {
  const field = getSelectedField();
  if (!field) return;
  field.options = document.getElementById("setOptions").value
    .split("\n")
    .map(s => s.trim())
    .filter(Boolean);
  renderFieldList();
});
document.getElementById("setDataType").addEventListener("change", renderSettingsPanel);

document.getElementById("deleteFieldBtn").addEventListener("click", () => {
  const field = getSelectedField();
  if (field) deleteField(field.id);
});

/* Every Formatting input writes into the selected field's "style" object */
function bindStyleSetting(elId, styleProp, transform) {
  document.getElementById(elId).addEventListener("input", () => {
    const field = getSelectedField();
    if (!field) return;
    const raw = document.getElementById(elId).value;
    field.style[styleProp] = transform ? transform(raw) : raw;
    renderFieldList();
  });
}
bindStyleSetting("fmtFontFamily", "fontFamily");
bindStyleSetting("fmtFontSize", "fontSize", Number);
bindStyleSetting("fmtFontColor", "fontColor");
bindStyleSetting("fmtBgColor", "bgColor");
bindStyleSetting("fmtBorderColor", "borderColor");
bindStyleSetting("fmtBorderRadius", "borderRadius", Number);
bindStyleSetting("fmtAlign", "align");

/* Width/Height live on the field itself (not the nested "style" object),
   since they also drive the drag/resize system - so they get their own
   small bind helper rather than reusing bindStyleSetting. */
function bindSizeSetting(elId, prop) {
  document.getElementById(elId).addEventListener("input", () => {
    const field = getSelectedField();
    if (!field) return;
    const raw = Number(document.getElementById(elId).value);
    if (!raw || raw <= 0) return;
    const screenEl = document.getElementById("dropZone");
    if (prop === "width") {
      const maxWidth = Math.max(MIN_WIDTH, screenEl.clientWidth - field.x);
      field.width = clamp(raw, MIN_WIDTH, maxWidth);
    } else {
      const maxHeight = Math.max(MIN_HEIGHT, screenEl.clientHeight - field.y);
      field.height = clamp(raw, MIN_HEIGHT, maxHeight);
    }
    renderFieldList();
  });
}
bindSizeSetting("fmtWidth", "width");
bindSizeSetting("fmtHeight", "height");

/* ---- VALIDATION SETTINGS: fill + wire up ---- */
function toggleRuleOn(checkboxId, enabled) {
  const box = document.getElementById(checkboxId).closest(".val-rule");
  if (box) box.classList.toggle("rule-on", enabled);
}

function fillValidationForm(field) {
  const v = field.validations;

  document.getElementById("valPresence").checked = v.presence;
  document.getElementById("valTypeCheck").checked = v.typeCheck;

  document.getElementById("valRangeEnabled").checked = v.rangeCheck.enabled;
  document.getElementById("valRangeMin").value = v.rangeCheck.min;
  document.getElementById("valRangeMax").value = v.rangeCheck.max;

  document.getElementById("valLengthEnabled").checked = v.lengthCheck.enabled;
  document.getElementById("valLengthMin").value = v.lengthCheck.min;
  document.getElementById("valLengthMax").value = v.lengthCheck.max;

  document.getElementById("valFormatEnabled").checked = v.formatCheck.enabled;
  document.getElementById("valFormatType").value = v.formatCheck.format;
  document.getElementById("valFormatCustom").value = v.formatCheck.customPattern;

  document.getElementById("valLookupEnabled").checked = v.lookupCheck.enabled;
  document.getElementById("valLookupValues").value = v.lookupCheck.allowedValues;

  document.getElementById("valMaskEnabled").checked = v.inputMask.enabled;
  document.getElementById("valMaskPattern").value = v.inputMask.pattern;
  document.getElementById("valMaskCustom").value = v.inputMask.customPattern;

  toggleRuleOn("valRangeEnabled", v.rangeCheck.enabled);
  toggleRuleOn("valLengthEnabled", v.lengthCheck.enabled);
  toggleRuleOn("valFormatEnabled", v.formatCheck.enabled);
  toggleRuleOn("valLookupEnabled", v.lookupCheck.enabled);
  toggleRuleOn("valMaskEnabled", v.inputMask.enabled);

  document.getElementById("wrapFormatCustom").classList.toggle("wrap-hidden", v.formatCheck.format !== "custom");
  document.getElementById("wrapMaskCustom").classList.toggle("wrap-hidden", v.inputMask.pattern !== "custom");
  updateMaskPreviewBox();
}

function wireValidationEvents() {
  const f = () => getSelectedField();

  document.getElementById("valPresence").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.presence = e.target.checked;
    renderFieldList();
  });
  document.getElementById("valTypeCheck").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.typeCheck = e.target.checked;
  });

  document.getElementById("valRangeEnabled").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.rangeCheck.enabled = e.target.checked;
    toggleRuleOn("valRangeEnabled", e.target.checked);
  });
  document.getElementById("valRangeMin").addEventListener("input", e => {
    const field = f(); if (!field) return; field.validations.rangeCheck.min = e.target.value;
  });
  document.getElementById("valRangeMax").addEventListener("input", e => {
    const field = f(); if (!field) return; field.validations.rangeCheck.max = e.target.value;
  });

  document.getElementById("valLengthEnabled").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.lengthCheck.enabled = e.target.checked;
    toggleRuleOn("valLengthEnabled", e.target.checked);
  });
  document.getElementById("valLengthMin").addEventListener("input", e => {
    const field = f(); if (!field) return; field.validations.lengthCheck.min = e.target.value;
  });
  document.getElementById("valLengthMax").addEventListener("input", e => {
    const field = f(); if (!field) return; field.validations.lengthCheck.max = e.target.value;
  });

  document.getElementById("valFormatEnabled").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.formatCheck.enabled = e.target.checked;
    toggleRuleOn("valFormatEnabled", e.target.checked);
  });
  document.getElementById("valFormatType").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.formatCheck.format = e.target.value;
    document.getElementById("wrapFormatCustom").classList.toggle("wrap-hidden", e.target.value !== "custom");
  });
  document.getElementById("valFormatCustom").addEventListener("input", e => {
    const field = f(); if (!field) return; field.validations.formatCheck.customPattern = e.target.value;
  });

  document.getElementById("valLookupEnabled").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.lookupCheck.enabled = e.target.checked;
    toggleRuleOn("valLookupEnabled", e.target.checked);
  });
  document.getElementById("valLookupValues").addEventListener("input", e => {
    const field = f(); if (!field) return; field.validations.lookupCheck.allowedValues = e.target.value;
  });

  document.getElementById("valMaskEnabled").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.inputMask.enabled = e.target.checked;
    toggleRuleOn("valMaskEnabled", e.target.checked);
    updateMaskPreviewBox();
    renderFieldList();
  });
  document.getElementById("valMaskPattern").addEventListener("change", e => {
    const field = f(); if (!field) return;
    field.validations.inputMask.pattern = e.target.value;
    document.getElementById("wrapMaskCustom").classList.toggle("wrap-hidden", e.target.value !== "custom");
    updateMaskPreviewBox();
    renderFieldList();
  });
  document.getElementById("valMaskCustom").addEventListener("input", e => {
    const field = f(); if (!field) return; field.validations.inputMask.customPattern = e.target.value;
    updateMaskPreviewBox();
    renderFieldList();
  });
}
wireValidationEvents();


/* =========================================================================
   8. TEST MODE
   ========================================================================= */
function renderTestForm() {
  const screen = document.getElementById("testScreen");
  screen.innerHTML = "";
  state.reviewConfirmed = false;
  document.getElementById("testResultLog").innerHTML =
    '<p class="hint">Your submission result will appear here, along with an explanation of which checks ran.</p>';

  if (state.fields.length === 0) {
    screen.innerHTML = '<div class="empty-msg">Build a form in the "Build" tab first.</div>';
    applyDeviceChrome();
    return;
  }

  let submitButtonRendered = false;
  let maxBottom = 0; // tracks the lowest edge used, for the fallback submit button

  state.fields.forEach(field => {
    maxBottom = Math.max(maxBottom, field.y + field.height);

    if (field.type === "submit") {
      // Render the Submit Button tool as a real <button>, fixed at its
      // designed position. The first one becomes the "primary" button
      // (id="testSubmitBtn") so the review-before-submit step can update
      // its text; any extra submit buttons still work, they just don't
      // get that text swap.
      const btn = buildTestSubmitButton(field, !submitButtonRendered);
      applyPosition(btn, field);
      screen.appendChild(btn);
      submitButtonRendered = true;
      return;
    }
    if (field.type === "label") {
      const lbl = buildLabelPreviewElement(field);
      applyPosition(lbl, field);
      screen.appendChild(lbl);
      return;
    }

    const fieldEl = buildTestFieldElement(field);
    applyPosition(fieldEl, field);
    screen.appendChild(fieldEl);

    // Verification is now configured in Field Settings. Linked double-entry
    // compares two existing text boxes, so no extra generated box is needed.
    // Manual checking compares the value against an expected value entered by the student.
  });

  // The review-before-submit box overlays most of the screen as a modal,
  // rather than needing its own design-time position.
  const reviewBox = document.createElement("div");
  reviewBox.className = "review-box";
  reviewBox.id = "reviewBox";
  reviewBox.style.display = "none";
  reviewBox.style.position = "absolute";
  reviewBox.style.left = "10px";
  reviewBox.style.right = "10px";
  reviewBox.style.top = "10px";
  reviewBox.style.zIndex = "50";
  screen.appendChild(reviewBox);

  if (!submitButtonRendered) {
    // No Submit Button tool has been dragged onto the form yet - show a
    // default one, positioned just below the lowest field, so students
    // can still test validation.
    const fallbackField = { x: 16, y: maxBottom + 16, width: Math.max(160, screen.clientWidth - 32), height: 46 };
    const btn = buildTestSubmitButton(null, true);
    applyPosition(btn, fallbackField);
    screen.appendChild(btn);
  }

  applyDeviceChrome();
}

/* Positions a Test Mode element to match its component's designed
   x/y/width/height. Height is a minimum, not a hard cap, so validation
   messages and other content are never clipped if they need more room. */
function applyPosition(el, field) {
  el.style.position = "absolute";
  el.style.left = field.x + "px";
  el.style.top = field.y + "px";
  el.style.width = field.width + "px";
  el.style.height = field.height + "px";
  el.style.boxSizing = "border-box";
}

/* Builds a real, working <button> for the Submit Button tool. Clicking it
   runs the full validation engine (see handleTestSubmit below) - saving
   the record to a database is a later step, not part of this one. */
function buildTestSubmitButton(field, isPrimary) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "test-submit-btn";
  if (isPrimary) btn.id = "testSubmitBtn";
  btn.textContent = field ? (field.label || "Submit") : "Submit";
  if (field) applyFieldStyle(btn, field);
  btn.addEventListener("click", handleTestSubmit);
  return btn;
}

function buildLabelPreviewElement(field) {
  // Real <label> element - display text only, never an input control
  const lbl = document.createElement("label");
  lbl.className = "test-screen-label";
  lbl.textContent = field.label;
  applyFieldStyle(lbl, field);
  return lbl;
}


function isVisualInputMaskField(field) {
  const mask = getMaskPattern(field);
  return !!mask && (field.type === "text" || field.type === "password" || field.type === "mask");
}

function isMaskSlot(ch) {
  return ch === "0" || ch === "9" || ch === "A" || ch === "X" || ch === "*";
}

function maskSlotAccepts(maskChar, typedChar) {
  if (maskChar === "0" || maskChar === "9") return /\d/.test(typedChar);
  if (maskChar === "A") return /[A-Za-z]/.test(typedChar);
  if (maskChar === "X" || maskChar === "*") return /^[A-Za-z0-9]$/.test(typedChar);
  return false;
}

function rawFromMaskedValue(maskedValue) {
  return String(maskedValue || "").replace(/[^A-Za-z0-9]/g, "");
}

function formatRawWithVisibleMask(rawValue, mask) {
  const raw = rawFromMaskedValue(rawValue);
  let rawIndex = 0;
  let display = "";
  let actual = "";

  for (const maskChar of mask) {
    if (isMaskSlot(maskChar)) {
      if (rawIndex < raw.length) {
        const typed = raw[rawIndex];
        display += typed;
        actual += typed;
        rawIndex++;
      } else {
        display += "X";
      }
    } else {
      display += maskChar;
      if (rawIndex > 0 || actual.length > 0) actual += maskChar;
    }
  }

  // Do not save trailing separators if the learner has not reached them yet.
  actual = actual.replace(/[\/\-\s:]+$/g, "");
  return { display, actual };
}

function createVisualMaskControl(field, input) {
  const mask = getMaskPattern(field);
  const widget = document.createElement("div");
  widget.className = "visual-mask-control";
  widget.tabIndex = 0;
  widget.setAttribute("role", "textbox");
  widget.setAttribute("aria-label", `${field.label || "Input mask"} input mask`);
  widget.dataset.forInput = input.id;

  const savedRaw = rawFromMaskedValue(state.testValues[field.id] || "");
  let rawValue = savedRaw;

  input.type = "hidden";
  input.dataset.visualMask = "true";

  function render() {
    const formatted = formatRawWithVisibleMask(rawValue, mask);
    widget.textContent = formatted.display;
    input.value = formatted.actual;
    state.testValues[field.id] = formatted.actual;
    widget.classList.toggle("mask-complete", rawValue.length >= [...mask].filter(isMaskSlot).length);
  }

  widget.addEventListener("keydown", (e) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      rawValue = rawValue.slice(0, -1);
      render();
      return;
    }

    if (e.key === "Delete") {
      e.preventDefault();
      rawValue = "";
      render();
      return;
    }

    if (e.key.length !== 1) return;
    e.preventDefault();

    const slots = [...mask].filter(isMaskSlot);
    if (rawValue.length >= slots.length) return;

    const nextMaskChar = slots[rawValue.length];
    if (!maskSlotAccepts(nextMaskChar, e.key)) return;

    rawValue += e.key;
    render();
  });

  widget.addEventListener("paste", (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData("text") || "";
    for (const ch of text.replace(/[^A-Za-z0-9]/g, "")) {
      const slots = [...mask].filter(isMaskSlot);
      if (rawValue.length >= slots.length) break;
      const nextMaskChar = slots[rawValue.length];
      if (maskSlotAccepts(nextMaskChar, ch)) rawValue += ch;
    }
    render();
  });

  widget.addEventListener("click", () => widget.focus());
  render();

  const holder = document.createElement("div");
  holder.className = "visual-mask-holder";
  holder.appendChild(widget);
  holder.appendChild(input);
  return holder;
}

function buildTestFieldElement(field) {
  const wrap = document.createElement("div");
  wrap.className = "test-screen-field";
  wrap.dataset.fieldId = field.id;

  const label = document.createElement("label");
  label.innerHTML = escapeHtml(field.label) + (field.validations.presence ? ' <span class="req-star">*</span>' : "");
  label.setAttribute("for", "test_" + field.id);
  wrap.appendChild(label);

  const inputId = "test_" + field.id;
  let input;

  if (field.type === "textarea") {
    input = document.createElement("textarea");
    input.rows = 3;
  } else if (field.type === "select") {
    input = document.createElement("select");
    const blank = document.createElement("option");
    blank.value = ""; blank.textContent = "-- choose --";
    input.appendChild(blank);
    field.options.forEach(opt => {
      const o = document.createElement("option");
      o.value = opt; o.textContent = opt;
      input.appendChild(o);
    });
  } else if (field.type === "radio") {
    input = document.createElement("div");
    field.options.forEach((opt, i) => {
      const rid = inputId + "_" + i;
      input.innerHTML += `
        <label style="font-weight:400; display:flex; align-items:center; gap:6px; margin:4px 0;">
          <input type="radio" name="${inputId}" value="${escapeHtml(opt)}" id="${rid}"> ${escapeHtml(opt)}
        </label>`;
    });
  } else if (field.type === "checkbox" || field.type === "confirm") {
    input = document.createElement("div");
    input.innerHTML = `<label style="font-weight:400; display:flex; align-items:center; gap:6px;">
        <input type="checkbox" id="${inputId}"> ${escapeHtml(field.placeholder || "Yes")}
      </label>`;
  } else if (field.type === "mask") {
    input = document.createElement("input");
    input.type = "text";
  } else {
    // Text / password controls map to real inputs. Numeric/email/phone behaviour
    // is controlled by Data Type and Validation Settings, not by separate tools.
    input = document.createElement("input");
    input.type = field.type === "password" ? "password" : "text";
  }

  if (input.tagName === "INPUT" || input.tagName === "TEXTAREA" || input.tagName === "SELECT") {
    input.id = inputId;
    if ("placeholder" in input) {
      // Normal placeholders are used only when there is no visual input mask.
      input.placeholder = field.placeholder || "";
    }
  }

  if (isVisualInputMaskField(field) && input.tagName === "INPUT") {
    const maskHolder = createVisualMaskControl(field, input);
    applyFieldStyle(maskHolder.querySelector(".visual-mask-control"), field);
    wrap.appendChild(maskHolder);
  } else {
    applyInputMaskWhileTyping(input, field);
    applyFieldStyle(input, field);
    bindTestInput(field, input);

    if (field.dataType === "Currency" && input.tagName === "INPUT") {
      const group = document.createElement("div");
      group.className = "currency-group";
      const symbol = document.createElement("span");
      symbol.className = "currency-symbol";
      symbol.textContent = CURRENCY_SYMBOLS[field.currency || "GBP"];
      group.appendChild(symbol);
      group.appendChild(input);
      wrap.appendChild(group);
    } else {
      wrap.appendChild(input);
    }
  }

  // Small technical description reminding students what is being checked
  const desc = document.createElement("div");
  desc.className = "field-desc";
  const v = field.validations;
  const bits = [`type: ${field.dataType || "n/a"}`];
  if (field.dataType === "Currency") bits.push(`currency: ${field.currency}`);
  if (v.presence) bits.push("required");
  if (v.typeCheck) bits.push("type check on");
  if (v.rangeCheck.enabled) bits.push(`range ${v.rangeCheck.min || "-∞"} to ${v.rangeCheck.max || "∞"}`);
  if (v.lengthCheck.enabled) bits.push(`length ${v.lengthCheck.min || 0}-${v.lengthCheck.max || "∞"}`);
  if (v.formatCheck.enabled && v.formatCheck.format !== "none") bits.push(`format: ${v.formatCheck.format}`);
  if (v.lookupCheck.enabled) bits.push("lookup check on");
  if (v.inputMask.enabled && v.inputMask.pattern !== "none") bits.push(`input mask: ${getMaskDisplayPattern(field)}`);
  const verificationName = getVerificationDisplayName(field);
  if (verificationName) bits.push(`verification: ${verificationName}`);
  desc.textContent = bits.join(" · ");
  wrap.appendChild(desc);

  const msg = document.createElement("div");
  msg.className = "field-msg";
  msg.id = "msg_" + field.id;
  wrap.appendChild(msg);

  return wrap;
}

function bindTestInput(field, input) {
  const key = field.id;
  if (!input) return;

  if (["INPUT", "TEXTAREA", "SELECT"].includes(input.tagName)) {
    if (Object.prototype.hasOwnProperty.call(state.testValues, key)) {
      if (input.type === "checkbox") input.checked = !!state.testValues[key];
      else input.value = state.testValues[key];
    }
    const eventName = input.tagName === "SELECT" || input.type === "checkbox" ? "change" : "input";
    input.addEventListener(eventName, () => {
      state.testValues[key] = input.type === "checkbox" ? input.checked : input.value;
    });
    return;
  }

  if (field.type === "radio") {
    input.querySelectorAll('input[type="radio"]').forEach(radio => {
      if (state.testValues[key] === radio.value) radio.checked = true;
      radio.addEventListener("change", () => {
        if (radio.checked) state.testValues[key] = radio.value;
      });
    });
    return;
  }

  const checkbox = input.querySelector('input[type="checkbox"]');
  if (checkbox) {
    if (Object.prototype.hasOwnProperty.call(state.testValues, key)) checkbox.checked = !!state.testValues[key];
    checkbox.addEventListener("change", () => { state.testValues[key] = checkbox.checked; });
  }
}

function bindTestInputByKey(key, input) {
  if (!input) return;
  if (Object.prototype.hasOwnProperty.call(state.testValues, key)) input.value = state.testValues[key];
  input.addEventListener("input", () => { state.testValues[key] = input.value; });
}

function collectCurrentRecord() {
  const record = { submittedAt: new Date().toLocaleTimeString() };
  state.fields.forEach(field => {
    if (field.type === "submit" || field.type === "label") return;
    const value = getFieldValue(field);
    record[field.label || field.id] = field.type === "checkbox" || field.type === "confirm" ? (value ? "Yes" : "No") : String(value ?? "");

  });
  return record;
}

function renderSavedRecordsTable() {
  if (!state.savedRecords.length) return "";
  const columns = Array.from(new Set(state.savedRecords.flatMap(record => Object.keys(record))));
  const head = columns.map(c => `<th>${escapeHtml(c)}</th>`).join("");
  const body = state.savedRecords.map(record =>
    `<tr>${columns.map(c => `<td>${escapeHtml(record[c] ?? "")}</td>`).join("")}</tr>`
  ).join("");
  return `<h3>Saved Form Data</h3><div class="saved-data-scroll"><table class="saved-data-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function buildConfirmFieldElement(field) {
  const wrap = document.createElement("div");
  wrap.className = "test-screen-field";
  wrap.dataset.confirmFor = field.id;

  const names = { confirmEmail: "Confirm email", confirmPassword: "Confirm password", doubleEntry: "Re-enter value" };
  const label = document.createElement("label");
  label.textContent = names[field.verification] + " *";
  wrap.appendChild(label);

  const input = document.createElement("input");
  input.type = field.verification === "confirmPassword" ? "password" : (field.dataType === "Email" ? "email" : "text");
  input.id = "confirm_" + field.id;
  bindTestInputByKey("confirm_" + field.id, input);
  wrap.appendChild(input);

  const msg = document.createElement("div");
  msg.className = "field-msg";
  msg.id = "msg_confirm_" + field.id;
  wrap.appendChild(msg);

  return wrap;
}


/* =========================================================================
   9. VALIDATION ENGINE
   Reads ONLY field.validations - the exact rules the student configured
   with checkboxes and dropdowns - and turns them into real checks with
   GCSE-friendly error messages. No regex is ever shown to the student
   unless they deliberately chose "Custom pattern" / "Custom mask".
   ========================================================================= */

function isEmptyValue(field, value) {
  if (field.type === "checkbox" || field.type === "confirm") return value !== true;
  return value === null || value === undefined || String(value).trim() === "";
}

function getFieldValue(field) {
  const el = document.getElementById("test_" + field.id);
  if (field.type === "checkbox" || field.type === "confirm") {
    return el ? el.checked : false;
  }
  if (field.type === "radio") {
    const checked = document.querySelector(`input[name="test_${field.id}"]:checked`);
    return checked ? checked.value : "";
  }
  return el ? el.value : "";
}

/* Converts a mask pattern like "0000/0000/00" into a matching regular expression.
   0 = any digit, A = any letter, X = any character.
   9 and * are still accepted for older saved masks. */
function maskToRegex(mask) {
  let pattern = "";
  for (const ch of mask) {
    if (ch === "0" || ch === "9") pattern += "\\d";
    else if (ch === "A") pattern += "[A-Za-z]";
    else if (ch === "X" || ch === "*") pattern += ".";
    else pattern += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + pattern + "$");
}

function getMaskPattern(field) {
  const rule = field.validations.inputMask;
  if (!rule || !rule.enabled || rule.pattern === "none") return "";
  return rule.pattern === "custom" ? (rule.customPattern || "") : (MASK_PRESETS[rule.pattern] || "");
}

function formatValueWithMask(rawValue, mask) {
  if (!mask) return rawValue;
  const raw = String(rawValue).replace(/[^A-Za-z0-9]/g, "");
  let out = "";
  let ri = 0;
  for (let mi = 0; mi < mask.length && ri < raw.length; mi++) {
    const m = mask[mi];
    const ch = raw[ri];
    if (m === "0" || m === "9") {
      if (/\d/.test(ch)) { out += ch; ri++; } else { ri++; mi--; }
    } else if (m === "A") {
      if (/[A-Za-z]/.test(ch)) { out += ch; ri++; } else { ri++; mi--; }
    } else if (m === "X" || m === "*") {
      out += ch; ri++;
    } else {
      out += m;
      if (ch === m) ri++;
    }
  }
  return out.slice(0, mask.length);
}

function applyInputMaskWhileTyping(input, field) {
  const mask = getMaskPattern(field);
  if (!mask || !input || !["INPUT", "TEXTAREA"].includes(input.tagName)) return;
  input.maxLength = mask.length;
  input.addEventListener("input", () => {
    input.value = formatValueWithMask(input.value, mask);
  });
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+()\d\s-]{7,16}$/;
const UK_POSTCODE_REGEX = /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s?\d[A-Za-z]{2}$/;
const DATE_FORMAT_REGEX = /^\d{2}\/\d{2}\/\d{4}$/;
const CURRENCY_FORMAT_REGEX = /^[£$€₦]?-?\d+(\.\d{1,2})?$/;

const FORMAT_CHECKERS = {
  email: v => EMAIL_REGEX.test(v.trim()),
  ukPostcode: v => UK_POSTCODE_REGEX.test(v.trim()),
  phone: v => PHONE_REGEX.test(v.trim()),
  dateFormat: v => DATE_FORMAT_REGEX.test(v.trim()),
  currency: v => CURRENCY_FORMAT_REGEX.test(v.trim())
};

/* --- GCSE-friendly type-check messages, one per data type --- */
function checkDataType(dataType, value) {
  const raw = String(value).trim();
  switch (dataType) {
    case "String":
      return { pass: true };
    case "Integer":
      return { pass: /^-?\d+$/.test(raw), message: "This must be a whole number." };
    case "Real":
    case "Decimal":
      return { pass: /^-?\d+(\.\d+)?$/.test(raw), message: "This must be a number." };
    case "Percentage": {
      const cleaned = raw.replace(/%$/, "");
      const isNum = /^-?\d+(\.\d+)?$/.test(cleaned);
      const num = Number(cleaned);
      return { pass: isNum && num >= 0 && num <= 100, message: "This must be a percentage between 0 and 100." };
    }
    case "Currency":
      return { pass: CURRENCY_FORMAT_REGEX.test(raw), message: "This must be a valid currency amount." };
    case "Boolean":
      return { pass: /^(true|false|yes|no|ticked|unticked)$/i.test(raw), message: "This must be true/false, yes/no, or ticked/unticked." };
    case "Date":
      return { pass: !isNaN(Date.parse(value)), message: "This must be a valid date." };
    case "Time":
      return { pass: /^([01]\d|2[0-3]):([0-5]\d)$/.test(raw), message: "This must be a valid time (e.g. 14:30)." };
    case "Email":
      return { pass: EMAIL_REGEX.test(raw), message: "This must be written as a valid email address." };
    case "Telephone":
      return { pass: PHONE_REGEX.test(raw), message: "This must be a valid phone number." };
    default:
      return { pass: true };
  }
}

/* Runs every ENABLED rule from field.validations on one field, in order,
   stopping at the first failure (so the student sees one clear message
   at a time rather than a wall of errors). Returns the technical log
   entries plus the single error message to show under the field. */
function validateSingleField(field) {
  const log = [];
  let errorMessage = null;
  const v = field.validations;
  const value = getFieldValue(field);
  const empty = isEmptyValue(field, value);
  const isBooleanWidget = field.type === "checkbox" || field.type === "confirm";

  // 1. PRESENCE CHECK
  if (v.presence) {
    const pass = !empty;
    log.push({ text: `Presence check (${field.label})`, pass });
    if (!pass) errorMessage = "This field cannot be left blank.";
  }

  // An empty, non-required field is not an error - skip everything else.
  if (empty) return { log, errorMessage };

  // 2. TYPE CHECK
  if (!errorMessage && v.typeCheck && !isBooleanWidget) {
    const result = checkDataType(field.dataType, value);
    log.push({ text: `Type check – ${field.dataType} (${field.label})`, pass: result.pass });
    if (!result.pass) errorMessage = result.message;
  }

  // 3. RANGE CHECK (Integer / Real / Decimal / Percentage / Currency / Date)
  if (!errorMessage && v.rangeCheck.enabled && (v.rangeCheck.min !== "" || v.rangeCheck.max !== "")) {
    let pass = true;
    if (field.dataType === "Date") {
      const d = new Date(value).getTime();
      const mn = v.rangeCheck.min ? new Date(v.rangeCheck.min).getTime() : -Infinity;
      const mx = v.rangeCheck.max ? new Date(v.rangeCheck.max).getTime() : Infinity;
      pass = !isNaN(d) && d >= mn && d <= mx;
    } else {
      const cleanValue = String(value).replace(/[£$€₦%]/g, "");
      const num = Number(cleanValue);
      const mn = v.rangeCheck.min === "" ? -Infinity : Number(v.rangeCheck.min);
      const mx = v.rangeCheck.max === "" ? Infinity : Number(v.rangeCheck.max);
      pass = !isNaN(num) && num >= mn && num <= mx;
    }
    log.push({ text: `Range check (${field.label}): ${value}, needs ${v.rangeCheck.min || "-∞"} to ${v.rangeCheck.max || "∞"}`, pass });
    if (!pass) errorMessage = "This value must be between the minimum and maximum values.";
  }

  // 4. LENGTH CHECK
  if (!errorMessage && v.lengthCheck.enabled && (v.lengthCheck.min !== "" || v.lengthCheck.max !== "")) {
    const len = String(value).length;
    const mn = v.lengthCheck.min === "" ? 0 : Number(v.lengthCheck.min);
    const mx = v.lengthCheck.max === "" ? Infinity : Number(v.lengthCheck.max);
    const pass = len >= mn && len <= mx;
    log.push({ text: `Length check (${field.label}): ${len} characters`, pass });
    if (!pass) errorMessage = "This does not meet the required number of characters.";
  }

  // 5. FORMAT CHECK
  if (!errorMessage && v.formatCheck.enabled && v.formatCheck.format !== "none") {
    const fmt = v.formatCheck.format;
    let pass;
    if (fmt === "custom") {
      try { pass = new RegExp(v.formatCheck.customPattern || "").test(value); }
      catch (e) { pass = false; }
    } else {
      pass = FORMAT_CHECKERS[fmt] ? FORMAT_CHECKERS[fmt](String(value)) : true;
    }
    log.push({ text: `Format check – ${fmt} (${field.label})`, pass });
    if (!pass) {
      const formatMessages = {
        email: "This must be written as a valid email address.",
        ukPostcode: "This must be a valid UK postcode.",
        phone: "This must be a valid phone number.",
        dateFormat: "This must be a valid date (DD/MM/YYYY).",
        currency: "This must be a valid currency amount.",
        custom: "This must follow the required pattern."
      };
      errorMessage = formatMessages[fmt] || "This must follow the required pattern.";
    }
  }

  // 6. LOOKUP CHECK
  if (!errorMessage && v.lookupCheck.enabled) {
    const allowed = (v.lookupCheck.allowedValues || "").split(",").map(s => s.trim()).filter(Boolean);
    const pass = allowed.length === 0
      ? true
      : allowed.some(a => a.toLowerCase() === String(value).trim().toLowerCase());
    log.push({ text: `Lookup check (${field.label}): must be one of [${allowed.join(", ")}]`, pass });
    if (!pass) errorMessage = "This value must match one of the allowed options.";
  }

  // 7. INPUT MASK
  if (!errorMessage && v.inputMask.enabled && v.inputMask.pattern !== "none") {
    const patternStr = v.inputMask.pattern === "custom"
      ? (v.inputMask.customPattern || "")
      : (MASK_PRESETS[v.inputMask.pattern] || "");
    const pass = patternStr ? maskToRegex(patternStr).test(value) : true;
    log.push({ text: `Input mask check (${field.label}): must match "${patternStr}"`, pass });
    if (!pass) errorMessage = "This value does not match the required input mask.";
  }

  return { log, errorMessage };
}

/* Handles the Test Mode submit click: validates every field, applies the
   red "invalid" border, shows inline messages, and runs verification
   (confirm email/password, double entry, review before submit). */
function handleTestSubmit() {
  const log = [];
  let allPassed = true;

  state.fields.forEach(field => {
    if (field.type === "submit" || field.type === "label") return;

    const msgEl = document.getElementById("msg_" + field.id);
    const inputEl = document.getElementById("test_" + field.id);
    const { log: fieldLog, errorMessage } = validateSingleField(field);
    log.push(...fieldLog);

    if (inputEl && ["INPUT", "SELECT", "TEXTAREA"].includes(inputEl.tagName)) {
      inputEl.classList.toggle("field-invalid", !!errorMessage);
      if (inputEl.dataset.visualMask === "true") {
        const visualMask = document.querySelector(`.visual-mask-control[data-for-input="${inputEl.id}"]`);
        if (visualMask) visualMask.classList.toggle("field-invalid", !!errorMessage);
      }
    }

    if (errorMessage) {
      allPassed = false;
      msgEl.className = "error-msg";
      msgEl.textContent = errorMessage;
    } else {
      msgEl.className = "ok-msg";
      msgEl.textContent = "✓ Looks good";
    }

    // Verification checks
    if (field.verification === "doubleEntryLinked") {
      const linkedField = state.fields.find(f => f.id === field.verificationTargetId);
      const original = getFieldValue(field);
      const linkedValue = linkedField ? getFieldValue(linkedField) : "";
      const pass = !!linkedField && original !== "" && original === linkedValue;
      log.push({ text: `Verification – double entry check (${field.label} matches ${linkedField ? linkedField.label : "missing linked field"})`, pass });
      if (!pass) {
        allPassed = false;
        msgEl.className = "error-msg";
        msgEl.textContent = linkedField ? "Double entry check failed: the two values do not match." : "Double entry check failed: choose a linked text box in Build Mode.";
      }
    }

    if (field.verification === "manualCheck") {
      const expected = String(field.manualVerificationValue || "");
      const actual = String(getFieldValue(field) ?? "");
      const pass = expected !== "" && actual === expected;
      log.push({ text: `Verification – manual checking (${field.label} checked against expected value)`, pass });
      if (!pass) {
        allPassed = false;
        msgEl.className = "error-msg";
        msgEl.textContent = expected ? "Manual checking failed: this value does not match the expected source value." : "Manual checking failed: enter an expected value in Build Mode.";
      }
    }
  });

  const needsReview = state.fields.some(f => f.verification === "reviewBeforeSubmit");
  if (allPassed && needsReview && !state.reviewConfirmed) {
    showReviewBox();
    log.push({ text: "Verification – review before submit: awaiting confirmation", pass: true });
    renderResultLog(log, null);
    return;
  }

  if (allPassed) {
    const record = collectCurrentRecord();
    state.savedRecords.push(record);
  }

  renderResultLog(log, allPassed);
}

function showReviewBox() {
  const box = document.getElementById("reviewBox");
  let rows = "";
  state.fields.forEach(field => {
    if (field.type === "submit" || field.type === "label") return;
    const val = getFieldValue(field);
    rows += `<tr><td>${escapeHtml(field.label)}</td><td>${escapeHtml(field.type === "checkbox" || field.type === "confirm" ? (val ? "Yes" : "No") : String(val))}</td></tr>`;
  });
  box.innerHTML = `<h3>Review your answers</h3><table>${rows}</table>
    <p style="margin:8px 0 0; font-size:11.5px;">Check everything is correct, then press submit again to confirm.</p>`;
  box.style.display = "block";
  state.reviewConfirmed = true;
  document.getElementById("testSubmitBtn").textContent = "Confirm and Submit";
}

function renderResultLog(log, allPassed) {
  const container = document.getElementById("testResultLog");
  container.innerHTML = "";

  // Simple, literal confirmation that the button press registered.
  // Saving the record to a database is a later step, not part of this one.
  const clickNote = document.createElement("div");
  clickNote.className = "hint";
  clickNote.style.margin = "0 0 8px";
  clickNote.textContent = "🖱️ Submit button clicked.";
  container.appendChild(clickNote);

  const banner = document.createElement("div");
  if (allPassed === null) {
    banner.className = "result-banner";
    banner.style.background = "#FFF3DD";
    banner.style.color = "#8A5B00";
    banner.textContent = "⏳ Please review your answers below, then submit again.";
  } else if (allPassed) {
    banner.className = "result-banner pass";
    banner.textContent = "✅ Form submitted successfully — every check passed.";
  } else {
    banner.className = "result-banner fail";
    banner.textContent = "❌ Submission blocked — fix the errors shown in red.";
  }
  container.appendChild(banner);

  log.forEach(item => {
    const line = document.createElement("div");
    line.className = "check-line " + (item.pass ? "pass" : "fail");
    line.textContent = (item.pass ? "PASS — " : "FAIL — ") + item.text;
    container.appendChild(line);
  });

  if (state.savedRecords.length) {
    const savedWrap = document.createElement("div");
    savedWrap.className = "saved-data-block";
    savedWrap.innerHTML = renderSavedRecordsTable();
    container.appendChild(savedWrap);
  }

  if (allPassed === true) {
    document.getElementById("testSubmitBtn").textContent = "Submit";
    state.reviewConfirmed = false;
  }
}


/* =========================================================================
   10. TECHNICAL TESTING TABLE
   ========================================================================= */
let testRowCounter = 0;

document.getElementById("addTestRow").addEventListener("click", addTestRow);

function addTestRow() {
  testRowCounter += 1;
  const tbody = document.getElementById("testTableBody");
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input type="text" value="TC${String(testRowCounter).padStart(2, "0")}"></td>
    <td><input type="text" list="fieldNamesList" placeholder="e.g. Age"></td>
    <td><input type="text" placeholder="e.g. 150"></td>
    <td><input type="text" placeholder="e.g. Error: max 100"></td>
    <td><input type="text" placeholder="What actually happened"></td>
    <td>
      <select>
        <option value="">--</option>
        <option value="Pass">Pass</option>
        <option value="Fail">Fail</option>
      </select>
    </td>
    <td><button type="button" class="row-delete" title="Delete row">🗑</button></td>
  `;
  tr.querySelector(".row-delete").addEventListener("click", () => tr.remove());
  tbody.appendChild(tr);
  refreshFieldNamesList();
}

function refreshFieldNamesList() {
  let list = document.getElementById("fieldNamesList");
  if (!list) {
    list = document.createElement("datalist");
    list.id = "fieldNamesList";
    document.body.appendChild(list);
  }
  list.innerHTML = state.fields.map(f => `<option value="${escapeHtml(f.label)}">`).join("");
}

addTestRow(); addTestRow(); addTestRow();


/* =========================================================================
   11. USER TESTING CHECKLIST
   ========================================================================= */
document.getElementById("saveUserTest").addEventListener("click", () => {
  state.savedUserTest = {
    easy: document.getElementById("u_easy").checked,
    labels: document.getElementById("u_labels").checked,
    errors: document.getElementById("u_errors").checked,
    layout: document.getElementById("u_layout").checked,
    accessLabels: document.getElementById("u_access_labels") ? document.getElementById("u_access_labels").checked : false,
    accessText: document.getElementById("u_access_text") ? document.getElementById("u_access_text").checked : false,
    accessColour: document.getElementById("u_access_colour") ? document.getElementById("u_access_colour").checked : false,
    accessButtons: document.getElementById("u_access_buttons") ? document.getElementById("u_access_buttons").checked : false,
    accessibility: document.getElementById("u_accessibility") ? document.getElementById("u_accessibility").value : "",
    confusing: document.getElementById("u_confusing").value,
    improvement: document.getElementById("u_improvement").value,
    rating: document.getElementById("u_rating").value
  };
  const msg = document.getElementById("userSaveMsg");
  msg.textContent = "Saved ✓";
  setTimeout(() => (msg.textContent = ""), 2500);
});


/* =========================================================================
   12. SUMMARY REPORT
   ========================================================================= */
document.getElementById("printReport").addEventListener("click", () => {
  renderSummary();
  window.print();
});

function renderSummary() {
  const el = document.getElementById("summaryContent");

  if (state.fields.length === 0) {
    el.innerHTML = '<p class="summary-empty">No fields have been created yet. Go to the Build tab to design your form.</p>';
    return;
  }

  let fieldsHtml = `<h3>Fields Created</h3><table><thead><tr>
      <th>Label</th><th>Tool</th><th>Data type</th><th>Required</th><th>Verification</th>
    </tr></thead><tbody>`;
  state.fields.forEach(f => {
    fieldsHtml += `<tr>
        <td>${escapeHtml(f.label)}</td>
        <td>${f.type}</td>
        <td>${f.dataType || "—"}</td>
        <td>${f.validations && f.validations.presence ? "Yes" : "No"}</td>
        <td>${f.verification && f.verification !== "none" ? f.verification : "—"}</td>
      </tr>`;
  });
  fieldsHtml += "</tbody></table>";

  const rulesUsed = new Set();
  state.fields.forEach(f => {
    if (f.type === "submit" || f.type === "label") return;
    const v = f.validations;
    if (v.presence) rulesUsed.add("Presence check");
    if (v.typeCheck) rulesUsed.add("Type check");
    if (v.rangeCheck.enabled) rulesUsed.add("Range check");
    if (v.lengthCheck.enabled) rulesUsed.add("Length check");
    if (v.formatCheck.enabled && v.formatCheck.format !== "none") rulesUsed.add("Format check");
    if (v.lookupCheck.enabled) rulesUsed.add("Lookup check");
    if (v.inputMask.enabled && v.inputMask.pattern !== "none") rulesUsed.add("Input mask");
  });
  const rulesHtml = `<h3>Validation Rules Used</h3>` +
    (rulesUsed.size
      ? [...rulesUsed].map(r => `<span class="pill">${r}</span>`).join("")
      : '<p class="summary-empty">No validation rules configured yet.</p>');

  const verUsed = new Set();
  state.fields.forEach(f => { if (f.verification && f.verification !== "none") verUsed.add(f.verification); });
  const verHtml = `<h3>Verification Methods Used</h3>` +
    (verUsed.size
      ? [...verUsed].map(v => `<span class="pill">${v}</span>`).join("")
      : '<p class="summary-empty">No verification methods configured yet.</p>');

  const rows = [...document.querySelectorAll("#testTableBody tr")];
  let pass = 0, fail = 0, blank = 0;
  let techRowsHtml = "";
  rows.forEach(row => {
    const cells = row.querySelectorAll("input, select");
    const vals = [...cells].map(c => c.value);
    const result = vals[5];
    if (result === "Pass") pass++; else if (result === "Fail") fail++; else blank++;
    techRowsHtml += `<tr><td>${escapeHtml(vals[0])}</td><td>${escapeHtml(vals[1])}</td><td>${escapeHtml(vals[2])}</td>
        <td>${escapeHtml(vals[3])}</td><td>${escapeHtml(vals[4])}</td><td>${escapeHtml(vals[5])}</td></tr>`;
  });
  const techHtml = `<h3>Technical Testing Results</h3>
      <p>${pass} passed · ${fail} failed · ${blank} not yet recorded (${rows.length} test cases total)</p>
      <table><thead><tr><th>Test ID</th><th>Field</th><th>Test Data</th><th>Expected</th><th>Actual</th><th>Result</th></tr></thead>
      <tbody>${techRowsHtml || '<tr><td colspan="6">No test cases recorded yet.</td></tr>'}</tbody></table>`;

  const u = state.savedUserTest;
  const userHtml = `<h3>User Testing Feedback</h3>` + (u
    ? `<table><tbody>
        <tr><th>Easy to use?</th><td>${u.easy ? "Yes" : "No"}</td></tr>
        <tr><th>Labels clear?</th><td>${u.labels ? "Yes" : "No"}</td></tr>
        <tr><th>Error messages helpful?</th><td>${u.errors ? "Yes" : "No"}</td></tr>
        <tr><th>Layout clear?</th><td>${u.layout ? "Yes" : "No"}</td></tr>
        <tr><th>Accessibility: labels/instructions clear?</th><td>${u.accessLabels ? "Yes" : "No"}</td></tr>
        <tr><th>Accessibility: readable text?</th><td>${u.accessText ? "Yes" : "No"}</td></tr>
        <tr><th>Accessibility: good colour contrast?</th><td>${u.accessColour ? "Yes" : "No"}</td></tr>
        <tr><th>Accessibility: controls large enough?</th><td>${u.accessButtons ? "Yes" : "No"}</td></tr>
        <tr><th>Accessibility improvement</th><td>${escapeHtml(u.accessibility || "—")}</td></tr>
        <tr><th>What was confusing</th><td>${escapeHtml(u.confusing || "—")}</td></tr>
        <tr><th>Suggested improvement</th><td>${escapeHtml(u.improvement || "—")}</td></tr>
        <tr><th>Rating</th><td>${u.rating ? u.rating + " / 5" : "—"}</td></tr>
      </tbody></table>`
    : '<p class="summary-empty">No user testing feedback saved yet. Go to the User Testing tab.</p>');

  const savedDataHtml = `<h3>Saved Form Data</h3>` + (state.savedRecords.length
    ? renderSavedRecordsTable().replace("<h3>Saved Form Data</h3>", "")
    : '<p class="summary-empty">No successful form submissions have been saved yet.</p>');

  el.innerHTML = fieldsHtml + rulesHtml + verHtml + techHtml + userHtml + savedDataHtml;
}


/* =========================================================================
   13. UTILITIES
   ========================================================================= */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* Applies a field's Formatting settings to a real DOM element - used by
   both the builder preview and Test Mode. */
/* Applies a field's Formatting settings to a real DOM element - used by
   both the builder preview and Test Mode.
   IMPORTANT: a <label> is text only. It must never gain a border or
   background here, or it starts looking like a textbox - font and
   alignment formatting still apply, box styling does not. */
function applyFieldStyle(el, field) {
  const s = field.style;
  if (!s || !el) return;
  const isLabelEl = el.tagName === "LABEL";

  el.style.fontFamily = s.fontFamily === "system" ? "" : s.fontFamily;
  el.style.fontSize = s.fontSize + "px";
  el.style.color = s.fontColor;
  el.style.textAlign = s.align;

  if (isLabelEl) {
    // Text-only element: background colour is allowed (useful for a
    // highlighted caption), but a border is still never applied - that's
    // what would make it look like an input again.
    el.style.backgroundColor = s.bgColor;
    el.style.border = "none";
    el.style.borderRadius = "0";
    el.style.padding = "2px 6px";
  } else {
    el.style.backgroundColor = s.bgColor;
    el.style.borderColor = s.borderColor;
    el.style.borderWidth = "1px";
    el.style.borderStyle = "solid";
    el.style.borderRadius = s.borderRadius + "px";
  }
}

/* Initial render on page load */
wirePhoneResize();
setBuildViewMode("design");
renderFieldList();
renderSettingsPanel();
applyDeviceChrome();
updatePhoneSelection();
updateAccordionUI();


/* =========================================================================
   14. SAVE / LOAD BRIDGE
   -------------------------------------------------------------------------
   The studio runs in a sandboxed frame without storage access. The ITCraft
   Lab page that hosts it saves the work (browser storage for guests, the
   learner's account when signed in). This bridge only exchanges a plain
   JSON snapshot with the parent window.
   ========================================================================= */
function readTestRows() {
  return Array.from(document.querySelectorAll("#testTableBody tr")).map(tr =>
    Array.from(tr.querySelectorAll("input, select")).map(el => el.value)
  );
}

function writeTestRows(rows) {
  document.getElementById("testTableBody").innerHTML = "";
  testRowCounter = 0;
  rows.forEach(values => {
    addTestRow();
    const cells = document.querySelectorAll("#testTableBody tr:last-child input, #testTableBody tr:last-child select");
    cells.forEach((el, i) => { if (typeof values[i] === "string") el.value = values[i]; });
  });
}

function writeUserTest(saved) {
  const ids = {
    easy: "u_easy", labels: "u_labels", errors: "u_errors", layout: "u_layout",
    accessLabels: "u_access_labels", accessText: "u_access_text",
    accessColour: "u_access_colour", accessButtons: "u_access_buttons",
    accessibility: "u_accessibility", confusing: "u_confusing",
    improvement: "u_improvement", rating: "u_rating"
  };
  Object.entries(ids).forEach(([key, id]) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = !!(saved && saved[key]);
    else el.value = saved && saved[key] != null ? saved[key] : "";
  });
}

function writeDeviceControls() {
  const d = state.device;
  const set = (id, prop, value) => { const el = document.getElementById(id); if (el) el[prop] = value; };
  set("deviceOS", "value", d.os);
  set("deviceSize", "value", d.sizePreset);
  set("deviceCustomWidth", "value", d.customWidth);
  set("deviceCustomHeight", "value", d.customHeight);
  set("sbShow", "checked", d.statusBar.show);
  set("sbBattery", "value", d.statusBar.battery);
  set("sbWifi", "checked", d.statusBar.wifi);
  set("sbTime", "value", d.statusBar.time);
  set("deviceScreenBg", "value", d.screenBgColor);
  const isCustom = d.sizePreset === "custom";
  document.getElementById("wrapCustomWidth").classList.toggle("wrap-hidden", !isCustom);
  document.getElementById("wrapCustomHeight").classList.toggle("wrap-hidden", !isCustom);
}

function formSnapshot() {
  return {
    format: "formcraft",
    version: 1,
    fields: state.fields,
    device: state.device,
    reviewConfirmed: state.reviewConfirmed,
    savedUserTest: state.savedUserTest,
    savedRecords: state.savedRecords,
    idCounters: idCounters,
    testRows: readTestRows()
  };
}

function loadSnapshot(snap) {
  if (!snap || snap.format !== "formcraft" || snap.version !== 1 || !Array.isArray(snap.fields)) return false;
  state.fields = snap.fields;
  state.device = Object.assign({}, state.device, snap.device || {});
  state.device.statusBar = Object.assign({}, state.device.statusBar, (snap.device && snap.device.statusBar) || {});
  state.reviewConfirmed = !!snap.reviewConfirmed;
  state.savedUserTest = snap.savedUserTest || null;
  state.savedRecords = Array.isArray(snap.savedRecords) ? snap.savedRecords : [];
  state.selectedFieldId = null;
  state.testValues = {};
  Object.keys(idCounters).forEach(k => delete idCounters[k]);
  Object.assign(idCounters, snap.idCounters || {});
  writeTestRows(Array.isArray(snap.testRows) && snap.testRows.length ? snap.testRows : [[], [], []]);
  writeUserTest(state.savedUserTest);
  writeDeviceControls();
  renderFieldList();
  renderSettingsPanel();
  applyDeviceChrome();
  updatePhoneSelection();
  refreshFieldNamesList();
  return true;
}

(function startBridge() {
  if (window.parent === window) return;
  let lastSent = JSON.stringify(formSnapshot());
  const blank = lastSent;
  window.addEventListener("message", e => {
    if (e.source !== window.parent || !e.data || typeof e.data !== "object") return;
    if (e.data.type === "formcraft:load") {
      if (e.data.snapshot ? loadSnapshot(e.data.snapshot) : loadSnapshot(JSON.parse(blank))) {
        lastSent = JSON.stringify(formSnapshot());
      }
    }
  });
  // Report changes. Polling keeps every existing editing path untouched.
  setInterval(() => {
    const now = JSON.stringify(formSnapshot());
    if (now === lastSent) return;
    lastSent = now;
    window.parent.postMessage({ type: "formcraft:changed", snapshot: JSON.parse(now) }, "*");
  }, 1500);
  window.parent.postMessage({ type: "formcraft:ready" }, "*");
})();
