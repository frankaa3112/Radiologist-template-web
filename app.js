// CXR 放射科結構化報告助手 - 核心邏輯

const DEFAULT_CATEGORIES = [
  {
    id: "lung",
    title: "Lung Parenchyma & Airways",
    phrases: [
      {
        id: "lung_normal_1",
        en: "No definite active lung consolidation.",
        type: "normal",
        defaultChecked: true,
      },
      {
        id: "lung_normal_2",
        en: "Clear bilateral lung fields without active infiltration.",
        type: "normal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_1",
        en: "Increased bilateral lung markings.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_2",
        en: "Increased infiltration in bilateral lower lung fields.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_3",
        en: "Patchy opacity in the right lower lung zone; pneumonia or atelectasis is considered.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_4",
        en: "Patchy opacity in the left lower lung zone; pneumonia or atelectasis is considered.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_5",
        en: "Mild pulmonary congestion / interstitial pulmonary edema.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_6",
        en: "Subsegmental atelectasis at bilateral lower lungs.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_7",
        en: "Fibrotic changes at bilateral apical lungs, favor post-inflammatory change.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "lung_abn_8",
        en: "Hyperinflation of bilateral lungs, compatible with COPD.",
        type: "abnormal",
        defaultChecked: false,
      },
    ],
  },
  {
    id: "pleura",
    title: "Pleura & Diaphragm",
    phrases: [
      {
        id: "pleura_normal_1",
        en: "Clear bilateral costophrenic angles.",
        type: "normal",
        defaultChecked: false,
      },
      {
        id: "pleura_normal_2",
        en: "No obvious pneumothorax.",
        type: "normal",
        defaultChecked: false,
      },
      {
        id: "pleura_abn_1",
        en: "Blunting of the right costophrenic angle, suspect mild right pleural effusion.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "pleura_abn_2",
        en: "Blunting of the left costophrenic angle, suspect mild left pleural effusion.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "pleura_abn_3",
        en: "Bilateral pleural effusion.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "pleura_abn_4",
        en: "Pleural thickening at bilateral apical regions.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "pleura_abn_5",
        en: "Elevation of the right hemidiaphragm.",
        type: "abnormal",
        defaultChecked: false,
      },
    ],
  },
  {
    id: "heart",
    title: "Heart & Mediastinum",
    phrases: [
      {
        id: "heart_normal_1",
        en: "Normal heart size.",
        type: "normal",
        defaultChecked: true,
      },
      {
        id: "heart_normal_2",
        en: "Unremarkable mediastinal contour.",
        type: "normal",
        defaultChecked: false,
      },
      {
        id: "heart_abn_1",
        en: "Borderline cardiomegaly.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "heart_abn_2",
        en: "Cardiomegaly.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "heart_abn_3",
        en: "Tortuosity and calcification of the aortic arch, favor atherosclerotic change.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "heart_abn_4",
        en: "Widening of the upper mediastinum.",
        type: "abnormal",
        defaultChecked: false,
      },
    ],
  },
  {
    id: "bone",
    title: "Bony Structures & Soft Tissues",
    phrases: [
      {
        id: "bone_normal_1",
        en: "The bony structures are unremarkable.",
        type: "normal",
        defaultChecked: true,
      },
      {
        id: "bone_abn_1",
        en: "Degenerative change of the thoracic spine with marginal spur formation.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "bone_abn_2",
        en: "Mild scoliosis of the thoracic spine.",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "bone_abn_3",
        en: "Old healed rib fracture(s).",
        type: "abnormal",
        defaultChecked: false,
      },
      {
        id: "bone_abn_4",
        en: "Subcutaneous emphysema at the chest wall.",
        type: "abnormal",
        defaultChecked: false,
      },
    ],
  },
  {
    id: "lines",
    title: "Tubes, Lines & Devices",
    phrases: [
      {
        id: "line_1",
        en: "Endotracheal tube in place, tip at appropriate position above the carina.",
        type: "device",
        defaultChecked: false,
      },
      {
        id: "line_2",
        en: "Nasogastric tube in place, tip below the left hemidiaphragm.",
        type: "device",
        defaultChecked: false,
      },
      {
        id: "line_3",
        en: "Central venous catheter via right internal jugular vein, tip at lower SVC.",
        type: "device",
        defaultChecked: false,
      },
      {
        id: "line_4",
        en: "Port-A catheter in place, tip at cavoatrial junction.",
        type: "device",
        defaultChecked: false,
      },
      {
        id: "line_5",
        en: "Pacemaker in situ at left upper chest wall.",
        type: "device",
        defaultChecked: false,
      },
      {
        id: "line_6",
        en: "Post median sternotomy with wire fixation.",
        type: "device",
        defaultChecked: false,
      },
    ],
  },
];

const STORAGE_KEY_CATEGORIES = "cxr_categories_data_v2";
const STORAGE_KEY_THEME = "cxr_report_theme_v1";
const BASE_DOC_TITLE = "CXR 放射科結構化報告助手 | Radiology Report Builder";
const PACS_SECRET_PREFIX = "CXR_PACS_FETCH";
const SEND_REPORT_SECRET_PREFIX = "CXR_SEND_REPORT";

// 應用程式狀態
const state = {
  categories: [],
  checkedIds: new Set(),
  searchQuery: "",
  isManuallyEdited: false,
  editingPhraseId: null, // 正在編輯的片語 ID
  addingCategoryId: null, // 正在分類內新增片語的分類 ID
  contextTarget: null, // 右鍵選單目標 { categoryId, phraseId, element }
  pacsDates: [], // 從 INFINITT PACS 擷取的舊片清單 [{ date, exam, label }]
  selectedPacsLabel: null,
  activePacsReqId: null,
  pacsPollTimer: null,
  pacsPollAttempts: 0,
  activeSendReqId: null,
  sendPollTimer: null,
  sendPollAttempts: 0,
};

// DOM 元素參照
const dom = {
  categoriesContainer: document.getElementById("categoriesContainer"),
  viewSelect: document.getElementById("viewSelect"),
  includeComparisonCheck: document.getElementById("includeComparisonCheck"),
  comparisonInput: document.getElementById("comparisonInput"),
  todayChipBtn: document.getElementById("todayChipBtn"),
  pacsFetchStatus: document.getElementById("pacsFetchStatus"),
  refreshPacsDatesBtn: document.getElementById("refreshPacsDatesBtn"),
  pacsDatesContainer: document.getElementById("pacsDatesContainer"),
  bulletStyleSelect: document.getElementById("bulletStyleSelect"),
  reportOutput: document.getElementById("reportOutput"),
  manualEditBanner: document.getElementById("manualEditBanner"),
  resyncBtn: document.getElementById("resyncBtn"),
  selectedCountBadge: document.getElementById("selectedCountBadge"),
  charCountLabel: document.getElementById("charCountLabel"),
  sendReportBtn: document.getElementById("sendReportBtn"),
  copyReportBtn: document.getElementById("copyReportBtn"),
  presetNormalBtn: document.getElementById("presetNormalBtn"),
  clearAllBtn: document.getElementById("clearAllBtn"),
  resetPhrasesBtn: document.getElementById("resetPhrasesBtn"),
  phraseSearchInput: document.getElementById("phraseSearchInput"),
  smartExcludeToggle: document.getElementById("smartExcludeToggle"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  themeIcon: document.getElementById("themeIcon"),
  themeLabel: document.getElementById("themeLabel"),
  phraseContextMenu: document.getElementById("phraseContextMenu"),
  ctxEditBtn: document.getElementById("ctxEditBtn"),
  ctxDeleteBtn: document.getElementById("ctxDeleteBtn"),
  toast: document.getElementById("toast"),
};

let toastTimer = null;

function init() {
  document.title = BASE_DOC_TITLE;
  loadTheme();
  loadCategories();
  applyNormalPreset(false);
  bindEvents();
  renderCategories();
  updateReportOutput();
}

function loadTheme() {
  const savedTheme = localStorage.getItem(STORAGE_KEY_THEME) || "dark";
  setTheme(savedTheme);
}

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(STORAGE_KEY_THEME, theme);
  if (theme === "dark") {
    dom.themeIcon.textContent = "☀️";
    dom.themeLabel.textContent = "淺色模式";
  } else {
    dom.themeIcon.textContent = "🌙";
    dom.themeLabel.textContent = "閱片室深色";
  }
}

function cloneDefaultCategories() {
  return DEFAULT_CATEGORIES.map((cat) => ({
    id: cat.id,
    title: cat.title,
    phrases: cat.phrases.map((p) => ({
      id: p.id,
      en: p.en,
      type: p.type,
      defaultChecked: Boolean(p.defaultChecked),
    })),
  }));
}

function loadCategories() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        state.categories = parsed;
        return;
      }
    }
  } catch (err) {
    console.warn("讀取片語庫失敗，使用預設片語:", err);
  }
  state.categories = cloneDefaultCategories();
}

function saveCategories() {
  try {
    localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(state.categories));
  } catch (err) {
    console.warn("儲存片語庫失敗:", err);
  }
}

function resetCategoriesToDefault() {
  if (!window.confirm("確定要將所有片語還原為系統預設值嗎？（新增或修改的片語將會重設）")) {
    return;
  }
  localStorage.removeItem(STORAGE_KEY_CATEGORIES);
  state.categories = cloneDefaultCategories();
  state.editingPhraseId = null;
  state.addingCategoryId = null;
  applyNormalPreset(false);
  renderCategories();
  updateReportOutput();
  showToast("已還原預設片語庫");
}

function openContextMenu(e, categoryId, phraseId, itemEl) {
  e.preventDefault();
  closeContextMenu();

  state.contextTarget = { categoryId, phraseId, element: itemEl };
  itemEl.classList.add("is-context-target");

  dom.phraseContextMenu.hidden = false;
  const menuWidth = dom.phraseContextMenu.offsetWidth || 132;
  const menuHeight = dom.phraseContextMenu.offsetHeight || 76;

  const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
  const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);

  dom.phraseContextMenu.style.left = `${Math.max(8, x)}px`;
  dom.phraseContextMenu.style.top = `${Math.max(8, y)}px`;
}

function closeContextMenu() {
  if (state.contextTarget && state.contextTarget.element) {
    state.contextTarget.element.classList.remove("is-context-target");
  }
  state.contextTarget = null;
  if (dom.phraseContextMenu) {
    dom.phraseContextMenu.hidden = true;
  }
}

function applyNormalPreset(shouldRender = true) {
  state.checkedIds.clear();
  state.categories.forEach((cat) => {
    cat.phrases.forEach((p) => {
      if (p.defaultChecked) {
        state.checkedIds.add(p.id);
      }
    });
  });

  if (shouldRender) {
    renderCategories();
    updateReportOutput();
    showToast("已套用標準正常 CXR 報告範本");
  }
}

function normalizePhraseText(text) {
  let clean = text.trim();
  if (!clean) return "";
  if (!/[.!?]$/.test(clean)) {
    clean += ".";
  }
  return clean;
}

// 新增片語
function addPhrase(categoryId, rawText, type = "abnormal", autoCheck = true) {
  const en = normalizePhraseText(rawText);
  if (!en) return false;

  const targetCat = state.categories.find((c) => c.id === categoryId);
  if (!targetCat) return false;

  const newPhrase = {
    id: `phrase_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    en,
    type,
    defaultChecked: false,
  };

  targetCat.phrases.push(newPhrase);
  saveCategories();
  state.addingCategoryId = null;

  if (autoCheck) {
    handlePhraseToggle(categoryId, newPhrase, true);
  } else {
    renderCategories();
  }
  showToast("已新增片語");
  return true;
}

// 修改片語
function updatePhrase(categoryId, phraseId, rawText, newType) {
  const en = normalizePhraseText(rawText);
  if (!en) {
    showToast("片語內容不可為空");
    return false;
  }

  const cat = state.categories.find((c) => c.id === categoryId);
  if (!cat) return false;

  const phrase = cat.phrases.find((p) => p.id === phraseId);
  if (!phrase) return false;

  phrase.en = en;
  phrase.type = newType;
  state.editingPhraseId = null;
  saveCategories();
  renderCategories();
  updateReportOutput();
  showToast("已更新片語");
  return true;
}

// 刪除片語
function deletePhrase(categoryId, phraseId) {
  const cat = state.categories.find((c) => c.id === categoryId);
  if (!cat) return;

  cat.phrases = cat.phrases.filter((p) => p.id !== phraseId);
  state.checkedIds.delete(phraseId);
  if (state.editingPhraseId === phraseId) {
    state.editingPhraseId = null;
  }
  saveCategories();
  renderCategories();
  updateReportOutput();
  showToast("已刪除片語");
}

function handlePhraseToggle(categoryId, phrase, isChecked) {
  if (isChecked) {
    state.checkedIds.add(phrase.id);

    // 智慧互斥：同分類下勾選異常時自動取消正常，勾選正常時自動取消異常
    if (dom.smartExcludeToggle.checked && (phrase.type === "normal" || phrase.type === "abnormal")) {
      const category = state.categories.find((c) => c.id === categoryId);
      if (category) {
        const oppositeType = phrase.type === "abnormal" ? "normal" : "abnormal";
        category.phrases.forEach((other) => {
          if (other.type === oppositeType && state.checkedIds.has(other.id)) {
            state.checkedIds.delete(other.id);
          }
        });
      }
    }
  } else {
    state.checkedIds.delete(phrase.id);
  }

  renderCategories();
  updateReportOutput();
}

function createInlineEditorRow({ initialText = "", initialType = "abnormal", placeholder = "輸入英文報告片語...", onSave, onCancel }) {
  const row = document.createElement("div");
  row.className = "phrase-edit-row";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "phrase-edit-input";
  input.value = initialText;
  input.placeholder = placeholder;

  const select = document.createElement("select");
  select.className = "phrase-edit-select";
  select.innerHTML = `
    <option value="abnormal" ${initialType === "abnormal" ? "selected" : ""}>Abnormal</option>
    <option value="normal" ${initialType === "normal" ? "selected" : ""}>Normal</option>
    <option value="device" ${initialType === "device" ? "selected" : ""}>Device</option>
  `;

  const btns = document.createElement("div");
  btns.className = "phrase-edit-btns";

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn btn-primary btn-sm";
  saveBtn.textContent = "儲存";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-outline btn-sm";
  cancelBtn.textContent = "取消";

  const submitEdit = () => {
    onSave(input.value, select.value);
  };

  saveBtn.addEventListener("click", submitEdit);
  cancelBtn.addEventListener("click", onCancel);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  });

  btns.appendChild(saveBtn);
  btns.appendChild(cancelBtn);

  row.appendChild(input);
  row.appendChild(select);
  row.appendChild(btns);

  // 自動聚焦輸入框
  requestAnimationFrame(() => {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  return row;
}

function renderCategories() {
  closeContextMenu();
  const query = state.searchQuery.trim().toLowerCase();
  dom.categoriesContainer.innerHTML = "";

  state.categories.forEach((cat) => {
    const filteredPhrases = cat.phrases.filter((p) => {
      if (!query) return true;
      return p.en.toLowerCase().includes(query);
    });

    if (query && filteredPhrases.length === 0 && state.addingCategoryId !== cat.id) {
      return;
    }

    const checkedInCat = cat.phrases.filter((p) => state.checkedIds.has(p.id)).length;

    const card = document.createElement("div");
    card.className = "category-card";

    // 分類標題列與「+」新增按鈕
    const header = document.createElement("div");
    header.className = "category-header";

    const titleEl = document.createElement("div");
    titleEl.className = "category-title";
    titleEl.textContent = cat.title;

    const headerActions = document.createElement("div");
    headerActions.className = "category-header-actions";

    if (checkedInCat > 0) {
      const countBadge = document.createElement("span");
      countBadge.className = "category-count";
      countBadge.textContent = `${checkedInCat} selected`;
      headerActions.appendChild(countBadge);
    }

    const addInCatBtn = document.createElement("button");
    addInCatBtn.type = "button";
    addInCatBtn.className = "btn-cat-add";
    addInCatBtn.textContent = "+";
    addInCatBtn.title = `Add phrase to ${cat.title}`;
    addInCatBtn.addEventListener("click", () => {
      state.addingCategoryId = state.addingCategoryId === cat.id ? null : cat.id;
      state.editingPhraseId = null;
      renderCategories();
    });
    headerActions.appendChild(addInCatBtn);

    header.appendChild(titleEl);
    header.appendChild(headerActions);
    card.appendChild(header);

    const list = document.createElement("div");
    list.className = "phrase-list";

    // 若正在此分類內新增片語，顯示行內新增表單
    if (state.addingCategoryId === cat.id) {
      const addRow = createInlineEditorRow({
        initialText: "",
        initialType: cat.id === "lines" ? "device" : "abnormal",
        placeholder: `Add phrase to ${cat.title}...`,
        onSave: (val, type) => {
          addPhrase(cat.id, val, type, true);
        },
        onCancel: () => {
          state.addingCategoryId = null;
          renderCategories();
        },
      });
      list.appendChild(addRow);
    }

    filteredPhrases.forEach((phrase) => {
      // 若該片語正在編輯中，顯示行內編輯器
      if (state.editingPhraseId === phrase.id) {
        const editRow = createInlineEditorRow({
          initialText: phrase.en,
          initialType: phrase.type,
          onSave: (val, type) => {
            updatePhrase(cat.id, phrase.id, val, type);
          },
          onCancel: () => {
            state.editingPhraseId = null;
            renderCategories();
          },
        });
        list.appendChild(editRow);
        return;
      }

      const isChecked = state.checkedIds.has(phrase.id);
      const label = document.createElement("label");
      label.className = [
        "phrase-item",
        isChecked ? "is-checked" : "",
        phrase.type === "abnormal" ? "is-abnormal" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = isChecked;
      checkbox.addEventListener("change", (e) => {
        handlePhraseToggle(cat.id, phrase, e.target.checked);
      });

      const content = document.createElement("div");
      content.className = "phrase-content";

      const enEl = document.createElement("div");
      enEl.className = "phrase-en";
      enEl.textContent = phrase.en;
      content.appendChild(enEl);

      // 右鍵開啟 Edit / Delete 選單
      label.addEventListener("contextmenu", (e) => {
        openContextMenu(e, cat.id, phrase.id, label);
      });

      label.appendChild(checkbox);
      label.appendChild(content);

      list.appendChild(label);
    });

    card.appendChild(list);
    dom.categoriesContainer.appendChild(card);
  });
}

function buildReportText() {
  const lines = [];

  // 1. 投照方式 (例如 Chest PA view:)
  const viewText = dom.viewSelect.value.trim();
  if (viewText) {
    lines.push(viewText);
  }

  // 2. 前期比較 (Comparison)
  if (dom.includeComparisonCheck.checked) {
    const compVal = dom.comparisonInput.value.trim();
    if (compVal) {
      const suffix = compVal.endsWith(".") ? "" : ".";
      lines.push(`Compared with previous CXR: ${compVal}${suffix}`);
    } else {
      lines.push("Compared with previous CXR:");
    }
  }

  // 空行分隔標頭與發現項目
  lines.push("");

  // 3. 依解剖分類順序收集已勾選片語
  const selectedPhrases = [];
  state.categories.forEach((cat) => {
    cat.phrases.forEach((phrase) => {
      if (state.checkedIds.has(phrase.id)) {
        selectedPhrases.push(phrase.en);
      }
    });
  });

  const bulletStyle = dom.bulletStyleSelect.value;
  selectedPhrases.forEach((text, idx) => {
    if (bulletStyle === "number") {
      lines.push(`${idx + 1}. ${text}`);
    } else {
      lines.push(`${bulletStyle}${text}`);
    }
  });

  return lines.join("\n");
}

function updateReportOutput() {
  const generated = buildReportText();
  dom.reportOutput.value = generated;
  state.isManuallyEdited = false;
  dom.manualEditBanner.hidden = true;
  updateStats();
}

function updateStats() {
  const count = state.checkedIds.size;
  dom.selectedCountBadge.textContent = `已選 ${count} 項片語`;
  dom.charCountLabel.textContent = `${dom.reportOutput.value.length} 字元`;
}

async function writeTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const prevStart = dom.reportOutput.selectionStart;
      const prevEnd = dom.reportOutput.selectionEnd;
      dom.reportOutput.select();
      const copied = document.execCommand("copy");
      if (typeof prevStart === "number" && typeof prevEnd === "number") {
        dom.reportOutput.setSelectionRange(prevStart, prevEnd);
      }
      return Boolean(copied);
    } catch {
      return false;
    }
  }
}

async function copyReportToClipboard() {
  const text = dom.reportOutput.value;
  if (!text.trim()) {
    showToast("報告內容為空，無法複製");
    return;
  }

  const ok = await writeTextToClipboard(text);
  if (ok) {
    showToast("✓ 已複製完整報告至剪貼簿！");
  } else {
    showToast("複製失敗，請手動選取文字複製");
  }
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.hidden = true;
  }, 2200);
}

// ============================================================================
// 分頁標題暗號 <-> AutoHotkey v2 (INFINITT PACS 舊片日期擷取 / 傳送報告至 chk060)
// ============================================================================
function updateDocumentTitle() {
  const tokens = [];
  if (state.activePacsReqId) {
    tokens.push(`[${PACS_SECRET_PREFIX}:${state.activePacsReqId}]`);
  }
  if (state.activeSendReqId) {
    tokens.push(`[${SEND_REPORT_SECRET_PREFIX}:${state.activeSendReqId}]`);
  }
  document.title = tokens.length > 0 ? `${tokens.join(" ")} ${BASE_DOC_TITLE}` : BASE_DOC_TITLE;
}

function cancelPacsPolling() {
  if (state.pacsPollTimer) {
    clearInterval(state.pacsPollTimer);
    state.pacsPollTimer = null;
  }
  state.activePacsReqId = null;
  state.pacsPollAttempts = 0;
  updateDocumentTitle();
}

function requestPacsDatesFromAhk() {
  cancelPacsPolling();

  const reqId = String(Date.now());
  state.activePacsReqId = reqId;
  state.pacsPollAttempts = 0;

  // 在分頁名稱中添加暗號供背景執行的 AutoHotkey v2 腳本偵測
  updateDocumentTitle();

  dom.pacsFetchStatus.textContent = "⏳ 擷取 PACS 舊片日期中...";
  dom.pacsFetchStatus.hidden = false;

  state.pacsPollTimer = setInterval(() => {
    pollPacsDatesScript(reqId);
  }, 250);
}

function pollPacsDatesScript(reqId) {
  if (state.activePacsReqId !== reqId) return;

  state.pacsPollAttempts += 1;
  if (state.pacsPollAttempts > 20) {
    // 超過 5 秒未收到 AHK 回應（例如尚未手動啟動 AHK 腳本）
    cancelPacsPolling();
    dom.pacsFetchStatus.textContent = "未偵測到 AHK 腳本回應";
    dom.pacsFetchStatus.hidden = false;
    return;
  }

  const script = document.createElement("script");
  script.src = `pacs_dates.js?r=${reqId}_${state.pacsPollAttempts}`;
  script.async = true;
  const cleanup = () => {
    if (script.parentNode) {
      script.parentNode.removeChild(script);
    }
  };
  script.onload = cleanup;
  script.onerror = cleanup;
  document.head.appendChild(script);
}

window.__handlePacsDatesResponse = function (payload) {
  if (!payload || !state.activePacsReqId) return;
  if (String(payload.requestId) !== state.activePacsReqId) return;

  // 收到對應回應後立即移除分頁標題暗號並停止輪詢
  cancelPacsPolling();

  if (!payload.foundPacs) {
    state.pacsDates = [];
    renderPacsDateButtons();
    dom.pacsFetchStatus.textContent = "未偵測到 INFINITT PACS 視窗";
    dom.pacsFetchStatus.hidden = false;
    return;
  }

  if (Array.isArray(payload.items)) {
    state.pacsDates = payload.items.map((it) => {
      const date = String(it.date || "").trim();
      const exam = String(it.exam || "").trim();
      const label = String(it.label || (exam ? `${date} ${exam}` : date)).trim();
      return { date, exam, label };
    }).filter((it) => it.date);
  } else if (Array.isArray(payload.dates)) {
    state.pacsDates = payload.dates.map((dt) => {
      const d = String(dt).trim();
      return { date: d, exam: "", label: d };
    }).filter((it) => it.date);
  } else {
    state.pacsDates = [];
  }

  renderPacsDateButtons();

  if (state.pacsDates.length > 0) {
    dom.pacsFetchStatus.textContent = `已擷取 ${state.pacsDates.length} 筆舊片`;
    dom.pacsFetchStatus.hidden = false;
    showToast(`✓ 已擷取 ${state.pacsDates.length} 筆 PACS 舊片資訊`);
  } else {
    dom.pacsFetchStatus.textContent = "未找到舊片資訊";
    dom.pacsFetchStatus.hidden = false;
  }
};

function renderPacsDateButtons() {
  dom.pacsDatesContainer.innerHTML = "";
  if (!dom.includeComparisonCheck.checked || state.pacsDates.length === 0) {
    dom.pacsDatesContainer.hidden = true;
    return;
  }

  dom.pacsDatesContainer.hidden = false;
  const labelEl = document.createElement("span");
  labelEl.className = "pacs-dates-label";
  labelEl.textContent = "PACS 舊片：";
  dom.pacsDatesContainer.appendChild(labelEl);

  const currentVal = dom.comparisonInput.value.trim();
  state.pacsDates.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = state.selectedPacsLabel
      ? state.selectedPacsLabel === item.label && currentVal === item.date
      : currentVal === item.date;
    btn.className = `chip chip-pacs-date${isActive ? " is-active" : ""}`;
    btn.dataset.pacsDate = item.date;
    btn.dataset.pacsLabel = item.label;
    btn.textContent = item.label;
    btn.addEventListener("click", () => {
      state.selectedPacsLabel = item.label;
      dom.includeComparisonCheck.checked = true;
      dom.comparisonInput.disabled = false;
      dom.comparisonInput.value = item.date;
      syncActivePacsDateChip();
      updateReportOutput();
    });
    dom.pacsDatesContainer.appendChild(btn);
  });
}

function syncActivePacsDateChip() {
  const currentVal = dom.comparisonInput.value.trim();
  dom.pacsDatesContainer.querySelectorAll(".chip-pacs-date").forEach((btn) => {
    const isActive = state.selectedPacsLabel
      ? btn.dataset.pacsLabel === state.selectedPacsLabel && btn.dataset.pacsDate === currentVal
      : btn.dataset.pacsDate === currentVal;
    btn.classList.toggle("is-active", isActive);
  });
}

function cancelSendReportPolling() {
  if (state.sendPollTimer) {
    clearInterval(state.sendPollTimer);
    state.sendPollTimer = null;
  }
  state.activeSendReqId = null;
  state.sendPollAttempts = 0;
  updateDocumentTitle();
  if (dom.sendReportBtn) {
    dom.sendReportBtn.disabled = false;
    dom.sendReportBtn.textContent = "📤 傳送報告";
  }
}

async function sendReportViaAhk() {
  const text = dom.reportOutput.value;
  if (!text.trim()) {
    showToast("報告內容為空，無法傳送");
    return;
  }

  // 先將報告文字寫入剪貼簿，確保 AHK 偵測到分頁暗號時能立即讀取完整內容
  const copied = await writeTextToClipboard(text);
  if (!copied) {
    showToast("無法寫入剪貼簿，傳送中止");
    return;
  }

  cancelSendReportPolling();

  const reqId = String(Date.now());
  state.activeSendReqId = reqId;
  state.sendPollAttempts = 0;

  if (dom.sendReportBtn) {
    dom.sendReportBtn.disabled = true;
    dom.sendReportBtn.textContent = "⏳ 傳送中...";
  }

  // 在分頁名稱中添加暗號供背景執行的 send_report.ahk 偵測
  updateDocumentTitle();

  state.sendPollTimer = setInterval(() => {
    pollSendReportResultScript(reqId);
  }, 250);
}

function pollSendReportResultScript(reqId) {
  if (state.activeSendReqId !== reqId) return;

  state.sendPollAttempts += 1;
  if (state.sendPollAttempts > 20) {
    // 超過 5 秒未收到 AHK 回應（例如尚未手動啟動 send_report.ahk）
    cancelSendReportPolling();
    showToast("未偵測到傳送報告 AHK 回應（請確認已啟動 send_report.ahk）");
    return;
  }

  const script = document.createElement("script");
  script.src = `send_report_result.js?r=${reqId}_${state.sendPollAttempts}`;
  script.async = true;
  const cleanup = () => {
    if (script.parentNode) {
      script.parentNode.removeChild(script);
    }
  };
  script.onload = cleanup;
  script.onerror = cleanup;
  document.head.appendChild(script);
}

window.__handleSendReportResponse = function (payload) {
  if (!payload || !state.activeSendReqId) return;
  if (String(payload.requestId) !== state.activeSendReqId) return;

  cancelSendReportPolling();

  if (payload.ok) {
    showToast("✓ 已將報告傳送至 chk060 放射科檢查結果登錄系統！");
  } else {
    showToast(payload.message || "傳送報告失敗");
  }
};

function bindEvents() {
  // 投照與比較欄位變更
  dom.viewSelect.addEventListener("change", updateReportOutput);

  dom.includeComparisonCheck.addEventListener("change", () => {
    const isChecked = dom.includeComparisonCheck.checked;
    dom.comparisonInput.disabled = !isChecked;
    dom.refreshPacsDatesBtn.hidden = !isChecked;

    if (isChecked) {
      renderPacsDateButtons();
      updateReportOutput();
      requestPacsDatesFromAhk();
    } else {
      cancelPacsPolling();
      dom.pacsFetchStatus.hidden = true;
      dom.pacsDatesContainer.hidden = true;
      updateReportOutput();
    }
  });

  dom.refreshPacsDatesBtn.addEventListener("click", () => {
    if (dom.includeComparisonCheck.checked) {
      requestPacsDatesFromAhk();
    }
  });

  dom.comparisonInput.addEventListener("input", () => {
    state.selectedPacsLabel = null;
    syncActivePacsDateChip();
    updateReportOutput();
  });

  dom.bulletStyleSelect.addEventListener("change", updateReportOutput);

  // 快速填入比較日期 Chips
  document.querySelectorAll(".chip[data-comp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const wasUnchecked = !dom.includeComparisonCheck.checked;
      state.selectedPacsLabel = null;
      dom.includeComparisonCheck.checked = true;
      dom.comparisonInput.disabled = false;
      dom.refreshPacsDatesBtn.hidden = false;
      dom.comparisonInput.value = btn.getAttribute("data-comp");
      syncActivePacsDateChip();
      updateReportOutput();
      if (wasUnchecked) {
        requestPacsDatesFromAhk();
      }
    });
  });

  dom.todayChipBtn.addEventListener("click", () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const wasUnchecked = !dom.includeComparisonCheck.checked;
    state.selectedPacsLabel = null;
    dom.includeComparisonCheck.checked = true;
    dom.comparisonInput.disabled = false;
    dom.refreshPacsDatesBtn.hidden = false;
    dom.comparisonInput.value = `${yyyy}-${mm}-${dd}`;
    syncActivePacsDateChip();
    updateReportOutput();
    if (wasUnchecked) {
      requestPacsDatesFromAhk();
    }
  });

  // 快速範本、清除與還原預設片語
  dom.presetNormalBtn.addEventListener("click", () => applyNormalPreset(true));
  dom.clearAllBtn.addEventListener("click", () => {
    state.checkedIds.clear();
    renderCategories();
    updateReportOutput();
    showToast("已清除所有勾選片語");
  });
  dom.resetPhrasesBtn.addEventListener("click", resetCategoriesToDefault);

  // 搜尋過濾
  dom.phraseSearchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderCategories();
  });

  // 右側文字框手動編輯偵測
  dom.reportOutput.addEventListener("input", () => {
    state.isManuallyEdited = true;
    dom.manualEditBanner.hidden = false;
    updateStats();
  });

  dom.resyncBtn.addEventListener("click", () => {
    updateReportOutput();
    showToast("已依左側勾選重新同步報告");
  });

  // 傳送報告、複製按鈕與快捷鍵 (Ctrl+Enter) 及 Esc 關閉右鍵選單
  dom.sendReportBtn.addEventListener("click", sendReportViaAhk);
  dom.copyReportBtn.addEventListener("click", copyReportToClipboard);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !dom.phraseContextMenu.hidden) {
      closeContextMenu();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      if (document.activeElement && document.activeElement.classList.contains("phrase-edit-input")) {
        return;
      }
      e.preventDefault();
      copyReportToClipboard();
    }
  });

  // 右鍵選單 Edit / Delete 動作
  dom.ctxEditBtn.addEventListener("click", () => {
    if (!state.contextTarget) return;
    const { phraseId } = state.contextTarget;
    closeContextMenu();
    state.editingPhraseId = phraseId;
    state.addingCategoryId = null;
    renderCategories();
  });

  dom.ctxDeleteBtn.addEventListener("click", () => {
    if (!state.contextTarget) return;
    const { categoryId, phraseId } = state.contextTarget;
    closeContextMenu();
    deletePhrase(categoryId, phraseId);
  });

  // 點擊外部、捲動或縮放視窗時自動關閉右鍵選單
  document.addEventListener("click", (e) => {
    if (!dom.phraseContextMenu.hidden && !dom.phraseContextMenu.contains(e.target)) {
      closeContextMenu();
    }
  });
  document.addEventListener("contextmenu", (e) => {
    if (!e.target.closest(".phrase-item")) {
      closeContextMenu();
    }
  });
  window.addEventListener("scroll", closeContextMenu, true);
  window.addEventListener("resize", closeContextMenu);

  // 主題切換
  dom.themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "light" : "dark");
  });
}

document.addEventListener("DOMContentLoaded", init);
