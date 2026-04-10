const STORAGE_KEYS = {
  map: "SERVER_COLOR_MAP"
};

const LEGACY_KEYS = {
  defaultColor: "DEFAULT_COLOR"
};

const DEFAULTS = {
  SERVER_COLOR_MAP: {
    localhost: "#2e7d32",
    "staging.example.com": "#ef6c00",
    "app.example.com": "#c62828"
  }
};

const PRESET_COLORS = [
  { label: "Red", value: "#c62828" },
  { label: "Green", value: "#2e7d32" },
  { label: "Orange", value: "#ef6c00" }
];

const statusNode = document.getElementById("status");
const rulesBodyNode = document.getElementById("rules-body");
const saveButton = document.getElementById("save");

let currentMap = {};
let editingHost = null;
let editDraftHost = "";
let editDraftColor = "#2563eb";
let draftHost = "";
let draftColor = "#2563eb";

function isValidHexColor(color) {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color);
}

function getContrastTextColor(backgroundColor) {
  if (!isValidHexColor(backgroundColor)) {
    return "#111111";
  }

  const hex = backgroundColor.length === 4
    ? `#${backgroundColor[1]}${backgroundColor[1]}${backgroundColor[2]}${backgroundColor[2]}${backgroundColor[3]}${backgroundColor[3]}`
    : backgroundColor;

  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return luminance > 0.5 ? "#111111" : "#ffffff";
}

function normalizeHostKey(rawHost) {
  if (!rawHost || typeof rawHost !== "string") {
    return "";
  }

  const trimmed = rawHost.trim().toLowerCase();
  if (!trimmed) {
    return "";
  }

  try {
    const withProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    return new URL(withProtocol).hostname.replace(/\.$/, "");
  } catch (_error) {
    return "";
  }
}

function sanitizeMap(serverColorMap) {
  if (!serverColorMap || typeof serverColorMap !== "object") {
    return {};
  }

  const normalizedMap = {};
  for (const [host, color] of Object.entries(serverColorMap)) {
    const normalizedHost = normalizeHostKey(host);
    const normalizedColor = typeof color === "string" ? color.trim().toLowerCase() : "";

    if (!normalizedHost || !isValidHexColor(normalizedColor)) {
      continue;
    }

    normalizedMap[normalizedHost] = normalizedColor;
  }

  return normalizedMap;
}

function setStatus(message, isError) {
  if (!statusNode) {
    return;
  }

  statusNode.textContent = message || "";
  statusNode.style.color = isError ? "#b91c1c" : "#166534";
}

function createButton(label, action, host, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.dataset.action = action;
  if (host) {
    button.dataset.host = host;
  }
  button.textContent = label;
  return button;
}

function isHostInputModified(value, baselineValue) {
  const normalizedCurrent = normalizeHostKey(value);
  const normalizedBaseline = normalizeHostKey(baselineValue);

  if (normalizedCurrent && normalizedBaseline) {
    return normalizedCurrent !== normalizedBaseline;
  }

  return String(value || "").trim().toLowerCase() !== String(baselineValue || "").trim().toLowerCase();
}

function setHostInputModifiedState(hostInput, baselineValue) {
  if (!hostInput) {
    return;
  }

  hostInput.classList.toggle("host-modified", isHostInputModified(hostInput.value, baselineValue));
}

function setPresetSelectionState(container, selectedColor) {
  if (!container) {
    return;
  }

  const normalizedSelected = String(selectedColor || "").trim().toLowerCase();
  for (const presetButton of container.querySelectorAll("button[data-color]")) {
    const isSelected = presetButton.dataset.color === normalizedSelected;
    presetButton.classList.toggle("active", isSelected);
    presetButton.setAttribute("aria-pressed", isSelected ? "true" : "false");
  }
}

function createColorPickerWithPresets(inputId, inputClassName, value, contextName) {
  const picker = document.createElement("div");
  picker.className = "color-picker-inline";

  const colorInput = document.createElement("input");
  colorInput.id = inputId;
  colorInput.className = inputClassName;
  colorInput.type = "color";
  colorInput.value = value;
  picker.append(colorInput);

  const presets = document.createElement("div");
  presets.className = "preset-colors";

  for (const preset of PRESET_COLORS) {
    const presetButton = createButton(preset.label, "select-preset-color", null, "small preset-color");
    presetButton.dataset.color = preset.value;
    presetButton.dataset.context = contextName;
    presetButton.title = `${preset.label} (${preset.value})`;
    presetButton.style.backgroundColor = preset.value;
    presetButton.style.color = getContrastTextColor(preset.value);
    presets.append(presetButton);
  }

  picker.append(presets);
  setPresetSelectionState(presets, value);
  return picker;
}

function createAddRow() {
  const row = document.createElement("tr");

  const hostCell = document.createElement("td");
  const hostInput = document.createElement("input");
  hostInput.id = "table-host-input";
  hostInput.className = "inline-host";
  hostInput.type = "text";
  hostInput.placeholder = "staging.example.com or https://staging.example.com";
  hostInput.value = draftHost;
  setHostInputModifiedState(hostInput, "");
  hostCell.append(hostInput);

  const colorCell = document.createElement("td");
  colorCell.append(createColorPickerWithPresets("table-color-input", "inline-color", draftColor, "new-rule"));

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "table-actions";
  actions.append(createButton("Add", "submit-new-rule", null, "small primary"));
  actionsCell.append(actions);

  row.append(hostCell, colorCell, actionsCell);
  return row;
}

function createEmptyStateRow() {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = 3;
  cell.textContent = "No rules configured.";
  row.append(cell);
  return row;
}

function createEditRow(host) {
  const row = document.createElement("tr");

  const hostCell = document.createElement("td");
  const hostInput = document.createElement("input");
  hostInput.id = "edit-host-input";
  hostInput.className = "inline-host";
  hostInput.type = "text";
  hostInput.value = editDraftHost;
  setHostInputModifiedState(hostInput, host);
  hostCell.append(hostInput);

  const colorCell = document.createElement("td");
  colorCell.append(createColorPickerWithPresets("edit-color-input", "inline-color", editDraftColor, "edit-rule"));

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "table-actions";
  actions.append(
    createButton("Update", "submit-edit-rule", host, "small primary"),
    createButton("Cancel", "cancel-edit", null, "small")
  );
  actionsCell.append(actions);

  row.append(hostCell, colorCell, actionsCell);
  return row;
}

function createRuleRow(host, color) {
  const row = document.createElement("tr");

  const hostCell = document.createElement("td");
  const hostCode = document.createElement("code");
  hostCode.className = "host-url";
  hostCode.textContent = host;
  hostCell.append(hostCode);

  const colorCell = document.createElement("td");
  const preview = document.createElement("span");
  preview.className = "color-preview";
  preview.style.background = color;
  preview.style.color = getContrastTextColor(color);
  preview.textContent = color.toLowerCase();
  colorCell.append(preview);

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "table-actions";
  actions.append(
    createButton("Edit", "edit-rule", host, "small"),
    createButton("Delete", "delete-rule", host, "small")
  );
  actionsCell.append(actions);

  row.append(hostCell, colorCell, actionsCell);
  return row;
}

function renderRulesTable() {
  if (!rulesBodyNode) {
    return;
  }

  const hosts = Object.keys(currentMap).sort();
  const rows = [];

  if (!hosts.length) {
    rows.push(createEmptyStateRow());
  } else {
    for (const host of hosts) {
      const color = currentMap[host];
      rows.push(host === editingHost ? createEditRow(host) : createRuleRow(host, color));
    }
  }

  rows.push(createAddRow());
  rulesBodyNode.replaceChildren(...rows);
  focusEditorIfNeeded();
}

function focusEditorIfNeeded() {
  if (!editingHost) {
    return;
  }

  const hostInputNode = document.getElementById("edit-host-input");
  if (hostInputNode) {
    hostInputNode.focus();
  }
}

function clearEditState() {
  editingHost = null;
  editDraftHost = "";
  editDraftColor = "#2563eb";
}

function submitNewRuleFromTable() {
  const hostInputNode = document.getElementById("table-host-input");
  const colorInputNode = document.getElementById("table-color-input");
  const host = normalizeHostKey(hostInputNode ? hostInputNode.value : "");
  const color = colorInputNode ? colorInputNode.value.trim() : "";

  if (!host) {
    setStatus("Enter a valid URL or host.", true);
    if (hostInputNode) {
      hostInputNode.focus();
    }
    return;
  }

  if (!isValidHexColor(color)) {
    setStatus("Select a valid hexadecimal color.", true);
    if (colorInputNode) {
      colorInputNode.focus();
    }
    return;
  }

  currentMap[host] = color.toLowerCase();
  draftHost = "";
  draftColor = color.toLowerCase();
  renderRulesTable();
  setStatus(`Rule ready to save: ${host}.`, false);
}

function submitInlineEditRule(originalHost) {
  const hostInputNode = document.getElementById("edit-host-input");
  const colorInputNode = document.getElementById("edit-color-input");
  const host = normalizeHostKey(hostInputNode ? hostInputNode.value : "");
  const color = colorInputNode ? colorInputNode.value.trim() : "";

  if (!originalHost || !currentMap[originalHost]) {
    clearEditState();
    renderRulesTable();
    return;
  }

  if (!host) {
    setStatus("Enter a valid URL or host.", true);
    if (hostInputNode) {
      hostInputNode.focus();
    }
    return;
  }

  if (!isValidHexColor(color)) {
    setStatus("Select a valid hexadecimal color.", true);
    if (colorInputNode) {
      colorInputNode.focus();
    }
    return;
  }

  if (host !== originalHost) {
    delete currentMap[originalHost];
  }

  currentMap[host] = color.toLowerCase();
  clearEditState();
  renderRulesTable();
  setStatus(`Rule ready to save: ${host}.`, false);
}

function onRulesTableClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const action = button.dataset.action;

  if (action === "submit-new-rule") {
    submitNewRuleFromTable();
    return;
  }

  if (action === "submit-edit-rule") {
    submitInlineEditRule(button.dataset.host);
    return;
  }

  if (action === "select-preset-color") {
    const context = button.dataset.context;
    const color = String(button.dataset.color || "").trim().toLowerCase();
    const inputId = context === "edit-rule" ? "edit-color-input" : "table-color-input";
    const colorInputNode = document.getElementById(inputId);
    if (!colorInputNode || !isValidHexColor(color)) {
      return;
    }

    colorInputNode.value = color;
    if (context === "edit-rule") {
      editDraftColor = color;
    } else {
      draftColor = color;
    }

    setPresetSelectionState(button.parentElement, color);
    return;
  }

  if (action === "cancel-edit") {
    clearEditState();
    renderRulesTable();
    setStatus("Edit canceled.", false);
    return;
  }

  const host = button.dataset.host;

  if (!host || !currentMap[host]) {
    return;
  }

  if (action === "edit-rule") {
    editingHost = host;
    editDraftHost = host;
    editDraftColor = currentMap[host];
    renderRulesTable();
    setStatus(`Editing rule: ${host}.`, false);
    return;
  }

  if (action === "delete-rule") {
    delete currentMap[host];
    if (editingHost === host) {
      clearEditState();
    }
    renderRulesTable();
    setStatus(`Rule deleted: ${host}. Remember to save.`, false);
  }
}

async function loadOptions() {
  const stored = await browser.storage.local.get([STORAGE_KEYS.map]);

  const storedMap = stored[STORAGE_KEYS.map] || DEFAULTS.SERVER_COLOR_MAP;
  currentMap = sanitizeMap(storedMap);
  clearEditState();
  draftHost = "";
  draftColor = "#2563eb";
  renderRulesTable();
}

async function saveOptions() {
  try {
    const normalizedMap = sanitizeMap(currentMap);

    await browser.storage.local.set({
      [STORAGE_KEYS.map]: normalizedMap
    });

    await browser.storage.local.remove(LEGACY_KEYS.defaultColor);

    currentMap = normalizedMap;
    renderRulesTable();
    setStatus("Settings saved.", false);
  } catch (error) {
    setStatus(error.message || "Unable to save settings.", true);
  }
}

if (rulesBodyNode) {
  rulesBodyNode.addEventListener("click", onRulesTableClick);
  rulesBodyNode.addEventListener("input", (event) => {
    const target = event.target;
    if (!target) {
      return;
    }

    if (target.id === "table-host-input") {
      setHostInputModifiedState(target, "");
      return;
    }

    if (target.id === "table-color-input") {
      draftColor = target.value.trim().toLowerCase();
      setPresetSelectionState(target.parentElement ? target.parentElement.querySelector(".preset-colors") : null, draftColor);
      return;
    }

    if (target.id === "edit-host-input") {
      setHostInputModifiedState(target, editingHost || "");
      return;
    }

    if (target.id === "edit-color-input") {
      editDraftColor = target.value.trim().toLowerCase();
      setPresetSelectionState(target.parentElement ? target.parentElement.querySelector(".preset-colors") : null, editDraftColor);
    }
  });

  rulesBodyNode.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      const target = event.target;
      if (!target) {
        return;
      }

      if (target.id === "table-host-input" || target.id === "table-color-input") {
        event.preventDefault();
        submitNewRuleFromTable();
        return;
      }

      if (target.id === "edit-host-input" || target.id === "edit-color-input") {
        event.preventDefault();
        submitInlineEditRule(editingHost);
      }
    }
  });
}

if (saveButton) {
  saveButton.addEventListener("click", saveOptions);
}

document.addEventListener("DOMContentLoaded", () => {
  loadOptions().catch(() => {
    setStatus("Unable to load current settings.", true);
  });
});

