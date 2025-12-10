// category-renderer.js
// Full category rendering with drag-drop, editing, tab groups

import { scheduleAutoSave } from './options.js';

let dropIndicatorEl = null;
let tgDropIndicatorEl = null;

let dragState = {
  catIndex: null,
  fromIndex: null,
  urlIndex: null
};

let tgUrlDragState = {
  catIndex: null,
  tgIndex: null,
  fromIndex: null
};

/**
 * Render all categories to the UI
 * @param {Array} config - Full configuration array
 * @param {HTMLElement} container - Container element
 */
export function renderAllCategories(config, container) {
  if (!Array.isArray(config)) config = [];

  container.innerHTML = "";

  if (config.length === 0) {
    container.innerHTML = "<p>No categories configured. Import a configuration or reset to defaults.</p>";
    return;
  }

  config.forEach((item, catIndex) => {
    const card = renderCategoryCard(item, catIndex, config);
    container.appendChild(card);
  });
}

/**
 * Render a single category card
 * @param {Object} item - Category item
 * @param {number} catIndex - Category index
 * @param {Array} config - Full config (for validation)
 * @returns {HTMLElement} Category card element
 */
function renderCategoryCard(item, catIndex, config) {
  const card = document.createElement("div");
  card.className = "data-type-card";
  card.dataset.categoryIndex = String(catIndex);

  // Header
  const header = renderCategoryHeader(item, catIndex);
  card.appendChild(header);

  // Body (collapsible content)
  const body = document.createElement("div");
  body.className = "category-body";

  // Token requirement row
  const tokenRow = renderTokenRequirementRow(item, catIndex);
  body.appendChild(tokenRow);

  // Divider
  const divider = document.createElement("div");
  divider.className = "data-type-divider";
  body.appendChild(divider);

  // URL list (unified URLs and Tab Groups)
  const urlList = renderUrlList(item, catIndex, config);
  body.appendChild(urlList);

  // Footer (Add URL, Add Tab Group buttons)
  const footer = renderCategoryFooter(catIndex);
  body.appendChild(footer);

  card.appendChild(body);

  return card;
}

/**
 * Render category header
 */
function renderCategoryHeader(item, catIndex) {
  const header = document.createElement("div");
  header.className = "data-type-header";

  // Collapse/expand button
  const collapseBtn = document.createElement("button");
  collapseBtn.className = "icon-btn category-toggle";
  collapseBtn.title = "Collapse/expand category";
  collapseBtn.textContent = "▾";

  // Name input
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "data-type-name-input";
  nameInput.value = item.category || "";
  nameInput.readOnly = true;

  // Actions
  const actions = document.createElement("div");
  actions.className = "data-type-actions";

  const testBtn = createButton("icon-btn dt-test", "🔍", "Run Test Hunt for this category");
  const editBtn = createButton("icon-btn dt-edit", "✏️", "Edit category name");
  const deleteBtn = createButton("icon-btn dt-delete", "🗑️", "Delete category");

  actions.appendChild(testBtn);
  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  header.appendChild(collapseBtn);
  header.appendChild(nameInput);
  header.appendChild(actions);

  return header;
}

/**
 * Render token requirement row
 */
function renderTokenRequirementRow(item, catIndex) {
  const tokenRow = document.createElement("div");
  tokenRow.className = "data-type-token-row";

  const label = document.createElement("label");
  label.className = "checkbox-row";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "requires-token-checkbox";
  checkbox.dataset.categoryIndex = String(catIndex);
  checkbox.checked = typeof item.requiresToken === "boolean" ? item.requiresToken : true;

  const labelText = document.createElement("span");
  labelText.textContent = "URLs for this category require a token placeholder (e.g. {token_value})";

  label.appendChild(checkbox);
  label.appendChild(labelText);
  tokenRow.appendChild(label);

  return tokenRow;
}

/**
 * Render unified URL list (URLs + Tab Groups)
 */
function renderUrlList(item, catIndex, config) {
  const urlList = document.createElement("div");
  urlList.className = "url-list";
  urlList.dataset.categoryIndex = String(catIndex);

  const urls = Array.isArray(item.urls) ? item.urls : [];
  const tabGroups = Array.isArray(item.tabGroups) ? item.tabGroups : [];
  const layout = Array.isArray(item.layout) ? item.layout : [];

  if (layout.length === 0) {
    // Fallback: just render URLs
    urls.forEach((url, urlIndex) => {
      if (typeof url !== "string") return;
      const row = renderUrlRow(url, catIndex, urlIndex, item);
      urlList.appendChild(row);
    });
  } else {
    // Unified rendering from layout
    layout.forEach((entry, layoutIndex) => {
      if (!entry || typeof entry !== "object") return;

      if (entry.kind === "url") {
        const urlIndex = typeof entry.urlIndex === "number" ? entry.urlIndex : -1;
        if (urlIndex < 0 || urlIndex >= urls.length) return;

        const url = urls[urlIndex];
        if (typeof url !== "string") return;

        const row = renderUrlRow(url, catIndex, urlIndex, item, layoutIndex);
        urlList.appendChild(row);
      } else if (entry.kind === "tabGroup") {
        const tgIndex = typeof entry.tabGroupIndex === "number" ? entry.tabGroupIndex : -1;
        if (tgIndex < 0 || tgIndex >= tabGroups.length) return;

        const group = tabGroups[tgIndex];
        if (!group || typeof group !== "object") return;

        const tgCard = renderTabGroupCard(group, catIndex, tgIndex, item, layoutIndex);
        urlList.appendChild(tgCard);
      }
    });
  }

  return urlList;
}

/**
 * Render a URL row
 */
function renderUrlRow(url, catIndex, urlIndex, categoryItem, layoutIndex = null) {
  const row = document.createElement("div");
  row.className = "url-row draggable-row";
  row.dataset.categoryIndex = String(catIndex);
  row.dataset.urlIndex = String(urlIndex);
  if (layoutIndex !== null) {
    row.dataset.layoutIndex = String(layoutIndex);
  }
  row.draggable = true;

  // URL label pill
  const urlLabel = document.createElement("span");
  urlLabel.className = "url-label-pill";
  urlLabel.textContent = "URL";

  // URL input
  const urlInput = document.createElement("input");
  urlInput.type = "text";
  urlInput.className = "url-input";
  urlInput.value = url;
  urlInput.readOnly = true;

  // Warning icon
  const warningIcon = document.createElement("span");
  warningIcon.className = "url-warning-icon hidden";
  warningIcon.title = "URL must include a {token_*} placeholder when required by this category.";
  warningIcon.textContent = "❗";

  // Actions
  const urlActions = document.createElement("div");
  urlActions.className = "url-actions";

  const testBtn = createButton("icon-btn url-test", "🔍", "Run Test Hunt for this URL");
  const editBtn = createButton("icon-btn url-edit", "✏️", "Edit URL");
  const deleteBtn = createButton("icon-btn url-delete", "🗑️", "Delete URL");

  urlActions.appendChild(testBtn);
  urlActions.appendChild(editBtn);
  urlActions.appendChild(deleteBtn);

  row.appendChild(urlLabel);
  row.appendChild(urlInput);
  row.appendChild(warningIcon);
  row.appendChild(urlActions);

  return row;
}

/**
 * Render a Tab Group card
 */
function renderTabGroupCard(group, catIndex, tgIndex, categoryItem, layoutIndex = null) {
  const tgCard = document.createElement("div");
  tgCard.className = "tabgroup-card draggable-row";
  tgCard.dataset.categoryIndex = String(catIndex);
  tgCard.dataset.tabgroupIndex = String(tgIndex);
  if (layoutIndex !== null) {
    tgCard.dataset.layoutIndex = String(layoutIndex);
  }
  tgCard.draggable = true;

  // Header row
  const tgHeaderRow = document.createElement("div");
  tgHeaderRow.className = "tabgroup-header-row";

  // Collapse toggle
  const tgToggle = createButton("icon-btn tg-toggle", "▾", "Collapse/expand Tab Group");

  // Tab Group label pill
  const tgLabel = document.createElement("span");
  tgLabel.className = "tabgroup-label-pill";
  tgLabel.textContent = "Tab Group";

  // Name input
  const tgNameInput = document.createElement("input");
  tgNameInput.type = "text";
  tgNameInput.className = "tabgroup-name-input";
  tgNameInput.value = group.name || "";
  tgNameInput.readOnly = true;
  tgNameInput.placeholder = "Tab Group name";

  // Actions
  const tgActions = document.createElement("div");
  tgActions.className = "tabgroup-actions";

  const testBtn = createButton("icon-btn tg-test", "🔍", "Run Test Hunt for this Tab Group");
  const editBtn = createButton("icon-btn tg-edit", "✏️", "Edit Tab Group name");
  const deleteBtn = createButton("icon-btn tg-delete", "🗑️", "Delete Tab Group");

  tgActions.appendChild(testBtn);
  tgActions.appendChild(editBtn);
  tgActions.appendChild(deleteBtn);

  tgHeaderRow.appendChild(tgToggle);
  tgHeaderRow.appendChild(tgLabel);
  tgHeaderRow.appendChild(tgNameInput);
  tgHeaderRow.appendChild(tgActions);

  // Body (collapsible)
  const tgBody = document.createElement("div");
  tgBody.className = "tg-body";

  // URL list inside Tab Group
  const tgUrlList = document.createElement("div");
  tgUrlList.className = "tg-url-list";
  tgUrlList.dataset.categoryIndex = String(catIndex);
  tgUrlList.dataset.tabgroupIndex = String(tgIndex);

  const groupUrls = Array.isArray(group.urls) ? group.urls : [];
  groupUrls.forEach((gUrl, gUrlIndex) => {
    if (typeof gUrl !== "string") return;
    const row = renderTabGroupUrlRow(gUrl, catIndex, tgIndex, gUrlIndex, categoryItem);
    tgUrlList.appendChild(row);
  });

  tgBody.appendChild(tgUrlList);

  // Footer (Add URL button)
  const tgFooter = document.createElement("div");
  tgFooter.className = "tg-url-footer";

  const tgAddUrlBtn = document.createElement("button");
  tgAddUrlBtn.className = "btn secondary tg-add-url-btn";
  tgAddUrlBtn.textContent = "Add URL";
  tgAddUrlBtn.dataset.categoryIndex = String(catIndex);
  tgAddUrlBtn.dataset.tabgroupIndex = String(tgIndex);

  tgFooter.appendChild(tgAddUrlBtn);
  tgBody.appendChild(tgFooter);

  tgCard.appendChild(tgHeaderRow);
  tgCard.appendChild(tgBody);

  return tgCard;
}

/**
 * Render a URL row inside a Tab Group
 */
function renderTabGroupUrlRow(url, catIndex, tgIndex, urlIndex, categoryItem) {
  const row = document.createElement("div");
  row.className = "tg-url-row draggable-row";
  row.dataset.categoryIndex = String(catIndex);
  row.dataset.tabgroupIndex = String(tgIndex);
  row.dataset.urlIndex = String(urlIndex);
  row.draggable = true;

  // URL label pill
  const tgUrlLabel = document.createElement("span");
  tgUrlLabel.className = "tabgroup-url-label-pill";
  tgUrlLabel.textContent = "URL";

  // URL input
  const urlInput = document.createElement("input");
  urlInput.type = "text";
  urlInput.className = "tg-url-input";
  urlInput.value = url;
  urlInput.readOnly = true;

  // Warning icon
  const warningIcon = document.createElement("span");
  warningIcon.className = "tg-url-warning-icon hidden";
  warningIcon.title = "URL must be non-empty and (when required by the category) include a {token_*} placeholder.";
  warningIcon.textContent = "❗";

  // Actions
  const urlActions = document.createElement("div");
  urlActions.className = "tg-url-actions";

  const testBtn = createButton("icon-btn tg-url-test", "🔍", "Run Test Hunt for this URL (in Tab Group)");
  const editBtn = createButton("icon-btn tg-url-edit", "✏️", "Edit URL");
  const deleteBtn = createButton("icon-btn tg-url-delete", "🗑️", "Delete URL");

  urlActions.appendChild(testBtn);
  urlActions.appendChild(editBtn);
  urlActions.appendChild(deleteBtn);

  row.appendChild(tgUrlLabel);
  row.appendChild(urlInput);
  row.appendChild(warningIcon);
  row.appendChild(urlActions);

  return row;
}

/**
 * Render category footer (Add URL, Add Tab Group buttons)
 */
function renderCategoryFooter(catIndex) {
  const footer = document.createElement("div");
  footer.className = "data-type-footer";

  const addUrlBtn = document.createElement("button");
  addUrlBtn.className = "btn secondary add-url-btn";
  addUrlBtn.textContent = "Add URL";
  addUrlBtn.dataset.categoryIndex = String(catIndex);

  const addTgBtn = document.createElement("button");
  addTgBtn.className = "btn secondary add-tabgroup-btn";
  addTgBtn.textContent = "Add Tab Group";
  addTgBtn.dataset.categoryIndex = String(catIndex);

  footer.appendChild(addUrlBtn);
  footer.appendChild(addTgBtn);

  return footer;
}

/**
 * Helper to create a button element
 */
function createButton(className, text, title) {
  const btn = document.createElement("button");
  btn.className = className;
  btn.textContent = text;
  btn.title = title;
  return btn;
}

