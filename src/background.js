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

function isValidHexColor(color) {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color);
}

function normalizeHost(rawHost) {
  if (!rawHost || typeof rawHost !== "string") {
    return "";
  }

  let value = rawHost.trim().toLowerCase();
  value = value.replace(/^https?:\/\//, "");
  value = value.replace(/\/.*$/, "");
  value = value.replace(/:\d+$/, "");
  return value;
}

function colorForContrast(backgroundColor) {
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

function resolveColorForHost(host, serverColorMap) {
  const normalizedHost = normalizeHost(host);

  if (!normalizedHost || !serverColorMap || typeof serverColorMap
      !== "object") {
    return null;
  }

  if (isValidHexColor(serverColorMap[normalizedHost])) {
    return serverColorMap[normalizedHost];
  }

  let bestMatch = "";
  for (const key of Object.keys(serverColorMap)) {
    const normalizedKey = normalizeHost(key);
    const value = serverColorMap[key];

    if (!normalizedKey || !isValidHexColor(value)) {
      continue;
    }

    if (normalizedHost === normalizedKey || normalizedHost.endsWith(
        `.${normalizedKey}`)) {
      if (normalizedKey.length > bestMatch.length) {
        bestMatch = normalizedKey;
      }
    }
  }

  return bestMatch ? serverColorMap[bestMatch] : null;
}

async function getConfig() {
  const stored = await browser.storage.local.get([STORAGE_KEYS.map]);

  return {
    serverColorMap: stored[STORAGE_KEYS.map] || DEFAULTS.SERVER_COLOR_MAP
  };
}

function getHostFromUrl(url) {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname;
  } catch (_error) {
    return "";
  }
}

async function applyThemeForWindow(windowId, url) {
  const {serverColorMap} = await getConfig();
  const host = getHostFromUrl(url);
  const color = resolveColorForHost(host, serverColorMap);

  if (!color) {
    await browser.theme.reset(windowId);
    return;
  }

  const textColor = colorForContrast(color);

  await browser.theme.update(windowId, {
    colors: {
      toolbar_field: color,
      toolbar_field_text: textColor,
      toolbar_field_text_we
    }
  });
}

async function applyThemeForActiveTab(windowId) {
  const tabs = await browser.tabs.query({active: true, windowId});
  if (!tabs.length) {
    return;
  }

  const activeTab = tabs[0];
  if (!activeTab.url) {
    return;
  }

  await applyThemeForWindow(windowId, activeTab.url);
}

async function applyThemeForAllWindows() {
  const windows = await browser.windows.getAll();
  for (const windowInfo of windows) {
    await applyThemeForActiveTab(windowInfo.id);
  }
}

browser.runtime.onInstalled.addListener(async () => {
  const current = await browser.storage.local.get([STORAGE_KEYS.map]);

  const patch = {};
  if (!current[STORAGE_KEYS.map]) {
    patch[STORAGE_KEYS.map] = DEFAULTS.SERVER_COLOR_MAP;
  }

  if (Object.keys(patch).length) {
    await browser.storage.local.set(patch);
  }

  await browser.storage.local.remove(LEGACY_KEYS.defaultColor);

  await applyThemeForAllWindows();
});

browser.tabs.onActivated.addListener(async (activeInfo) => {
  await applyThemeForActiveTab(activeInfo.windowId);
});

browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!tab.active) {
    return;
  }

  if (changeInfo.url || changeInfo.status === "complete") {
    await applyThemeForWindow(tab.windowId, tab.url || changeInfo.url || "");
  }
});

browser.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === browser.windows.WINDOW_ID_NONE) {
    return;
  }
  await applyThemeForActiveTab(windowId);
});

browser.runtime.onMessage.addListener(async (message, sender) => {
  if (!message || message.type !== "PAGE_URL_CHANGED") {
    return;
  }

  if (!sender.tab || typeof sender.tab.windowId !== "number") {
    return;
  }

  await applyThemeForWindow(sender.tab.windowId, message.url || "");
});

browser.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName !== "local") {
    return;
  }

  if (changes[STORAGE_KEYS.map]) {
    await applyThemeForAllWindows();
  }
});

applyThemeForAllWindows().catch(() => {
  // Ignore startup races where no browser windows are ready yet.
});

