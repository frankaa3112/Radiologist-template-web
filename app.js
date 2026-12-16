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
const STORAGE_KEY_HEADER_HIDDEN = "cxr_header_hidden_v1";
const STORAGE_KEY_SPLIT_RATIO = "cxr_split_ratio_v1";
const DEFAULT_SPLIT_RATIO = 54.5;
const BASE_DOC_TITLE = "CXR 放射科結構化報告助手 | Radiology Report Builder";
const PACS_SECRET_PREFIX = "CXR_PACS_FETCH";
const SEND_REPORT_SECRET_PREFIX = "CXR_SEND_REPORT";
const MAX_UNDO_HISTORY = 50;

const CATEGORY_SHORT_LABELS = {
  lung: "Lung",
  pleura: "Pleura",
  heart: "Heart",
  bone: "Bone",
  lines: "Devices",
};

// 應用程式狀態
const state = {
  categories: [],
  checkedIds: new Set(),
  selectedOrder: [], // 已勾選片語的顯示順序（支援拖曳調整）
  draggingBulletId: null,
  undoStack: [],
  lastViewValue: "",
  lastBulletStyle: "",
  searchQuery: "",
  activeFilter: "all", // "all" | "selected" | categoryId
  collapsedCategories: new Set(),
  kbActiveIndex: -1,
  visiblePhraseEntries: [], // [{ categoryId, phrase, element }]
  reportAc: {
    items: [],
    activeIndex: 0,
    lineStart: 0,
    replaceEnd: 0,
    prefix: "",
    lineIndex: 0,
  },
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
  workspace: document.querySelector(".workspace"),
  workspaceResizer: document.getElementById("workspaceResizer"),
  categoriesContainer: document.getElementById("categoriesContainer"),
  viewSelect: document.getElementById("viewSelect"),
  includeComparisonCheck: document.getElementById("includeComparisonCheck"),
  comparisonInput: document.getElementById("comparisonInput"),
  todayChipBtn: document.getElementById("todayChipBtn"),
  pacsFetchStatus: document.getElementById("pacsFetchStatus"),
  refreshPacsDatesBtn: document.getElementById("refreshPacsDatesBtn"),
  pacsDatesContainer: document.getElementById("pacsDatesContainer"),
  bulletStyleSelect: document.getElementById("bulletStyleSelect"),
  reportBulletList: document.getElementById("reportBulletList"),
  reportOutput: document.getElementById("reportOutput"),
  reportAutocomplete: document.getElementById("reportAutocomplete"),
  manualEditBanner: document.getElementById("manualEditBanner"),
  resyncBtn: document.getElementById("resyncBtn"),
  sendReportBtn: document.getElementById("sendReportBtn"),
  presetNormalBtn: document.getElementById("presetNormalBtn"),
  clearAllBtn: document.getElementById("clearAllBtn"),
  resetPhrasesBtn: document.getElementById("resetPhrasesBtn"),
  phraseSearchInput: document.getElementById("phraseSearchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  searchMatchCount: document.getElementById("searchMatchCount"),
  searchShortcutHint: document.getElementById("searchShortcutHint"),
  categoryFilterBar: document.getElementById("categoryFilterBar"),
  smartExcludeToggle: document.getElementById("smartExcludeToggle"),
  settingsWrapper: document.getElementById("settingsWrapper"),
  settingsToggleBtn: document.getElementById("settingsToggleBtn"),
  settingsPanel: document.getElementById("settingsPanel"),
  appHeader: document.getElementById("appHeader"),
  hideHeaderBtn: document.getElementById("hideHeaderBtn"),
  showHeaderBtn: document.getElementById("showHeaderBtn"),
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
  loadHeaderVisibility();
  loadSplitRatio();
  loadCategories();
  applyNormalPreset(false);
  state.lastViewValue = dom.viewSelect.value;
  state.lastBulletStyle = dom.bulletStyleSelect.value;
  bindEvents();
  renderCategories();
  updateReportOutput();
}

function clampSplitRatio(ratio) {
  const num = Number(ratio);
  if (!Number.isFinite(num)) return DEFAULT_SPLIT_RATIO;
  return Math.max(25, Math.min(75, num));
}

function setSplitRatio(ratio, persist = true) {
  if (!dom.workspace) return;
  const clamped = clampSplitRatio(ratio);
  dom.workspace.style.setProperty("--left-pane-ratio", `${clamped.toFixed(2)}%`);
  if (dom.workspaceResizer) {
    dom.workspaceResizer.setAttribute("aria-valuenow", String(Math.round(clamped)));
  }
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY_SPLIT_RATIO, clamped.toFixed(2));
    } catch (err) {
      console.warn("儲存欄位寬度比例失敗:", err);
    }
  }
}

function loadSplitRatio() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_SPLIT_RATIO);
    if (saved !== null) {
      setSplitRatio(parseFloat(saved), false);
      return;
    }
  } catch (err) {
    console.warn("讀取欄位寬度比例失敗:", err);
  }
  setSplitRatio(DEFAULT_SPLIT_RATIO, false);
}

function initWorkspaceResizer() {
  if (!dom.workspace || !dom.workspaceResizer) return;
  let dragging = false;

  const updateFromClientX = (clientX) => {
    const rect = dom.workspace.getBoundingClientRect();
    const style = window.getComputedStyle(dom.workspace);
    const padLeft = parseFloat(style.paddingLeft) || 0;
    const padRight = parseFloat(style.paddingRight) || 0;
    const resizerWidth = dom.workspaceResizer.offsetWidth || 14;
    const availableWidth = rect.width - padLeft - padRight - resizerWidth;
    if (availableWidth <= 0) return;

    const minPanePx = 280;
    const rawLeftPx = clientX - rect.left - padLeft - resizerWidth / 2;
    const clampedPx = Math.max(minPanePx, Math.min(availableWidth - minPanePx, rawLeftPx));
    const ratio = (clampedPx / availableWidth) * 100;
    setSplitRatio(ratio, false);
  };

  dom.workspaceResizer.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    dom.workspaceResizer.classList.add("is-dragging");
    document.body.classList.add("is-resizing-columns");
    dom.workspaceResizer.setPointerCapture(e.pointerId);
    closeReportAutocomplete();
  });

  dom.workspaceResizer.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  });

  const finishDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    dom.workspaceResizer.classList.remove("is-dragging");
    document.body.classList.remove("is-resizing-columns");
    if (e && dom.workspaceResizer.hasPointerCapture(e.pointerId)) {
      dom.workspaceResizer.releasePointerCapture(e.pointerId);
    }
    const current = parseFloat(dom.workspace.style.getPropertyValue("--left-pane-ratio"));
    setSplitRatio(Number.isFinite(current) ? current : DEFAULT_SPLIT_RATIO, true);
  };

  dom.workspaceResizer.addEventListener("pointerup", finishDrag);
  dom.workspaceResizer.addEventListener("pointercancel", finishDrag);

  dom.workspaceResizer.addEventListener("dblclick", () => {
    setSplitRatio(DEFAULT_SPLIT_RATIO, true);
    showToast("已重設左右欄位寬度");
  });

  dom.workspaceResizer.addEventListener("keydown", (e) => {
    const current = parseFloat(dom.workspace.style.getPropertyValue("--left-pane-ratio")) || DEFAULT_SPLIT_RATIO;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplitRatio(current - 2, true);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplitRatio(current + 2, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      setSplitRatio(DEFAULT_SPLIT_RATIO, true);
      showToast("已重設左右欄位寬度");
    }
  });
}

function loadHeaderVisibility() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_HEADER_HIDDEN) === "true";
    setHeaderHidden(saved);
  } catch (err) {
    console.warn("讀取標題列狀態失敗:", err);
  }
}

function setHeaderHidden(hidden) {
  document.body.classList.toggle("header-hidden", hidden);
  if (dom.appHeader) {
    dom.appHeader.hidden = hidden;
  }
  if (dom.showHeaderBtn) {
    dom.showHeaderBtn.hidden = !hidden;
  }
  if (hidden) {
    closeSettingsPanel();
  }
  try {
    localStorage.setItem(STORAGE_KEY_HEADER_HIDDEN, String(hidden));
  } catch (err) {
    console.warn("儲存標題列狀態失敗:", err);
  }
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

function closeSettingsPanel() {
  if (!dom.settingsPanel) return;
  dom.settingsPanel.hidden = true;
  if (dom.settingsToggleBtn) {
    dom.settingsToggleBtn.setAttribute("aria-expanded", "false");
  }
}

function toggleSettingsPanel() {
  if (!dom.settingsPanel) return;
  const willOpen = dom.settingsPanel.hidden;
  dom.settingsPanel.hidden = !willOpen;
  if (dom.settingsToggleBtn) {
    dom.settingsToggleBtn.setAttribute("aria-expanded", String(willOpen));
  }
}

function cloneCategories(categories) {
  return categories.map((cat) => ({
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

function captureSnapshot(label = "", overrides = {}) {
  return {
    label,
    categories: cloneCategories(state.categories),
    selectedOrder: [...state.selectedOrder],
    viewValue: overrides.viewValue !== undefined ? overrides.viewValue : dom.viewSelect.value,
    includeComparison:
      overrides.includeComparison !== undefined
        ? overrides.includeComparison
        : dom.includeComparisonCheck.checked,
    comparisonValue:
      overrides.comparisonValue !== undefined ? overrides.comparisonValue : dom.comparisonInput.value,
    selectedPacsLabel:
      overrides.selectedPacsLabel !== undefined ? overrides.selectedPacsLabel : state.selectedPacsLabel,
    bulletStyle:
      overrides.bulletStyle !== undefined ? overrides.bulletStyle : dom.bulletStyleSelect.value,
    reportOutputValue: dom.reportOutput.value,
    isManuallyEdited: state.isManuallyEdited,
  };
}

function pushUndoSnapshot(label = "", overrides = {}) {
  state.undoStack.push(captureSnapshot(label, overrides));
  if (state.undoStack.length > MAX_UNDO_HISTORY) {
    state.undoStack.shift();
  }
}

function undoLastAction() {
  if (state.undoStack.length === 0) {
    showToast("沒有可復原的操作");
    return;
  }

  const snapshot = state.undoStack.pop();
  state.categories = cloneCategories(snapshot.categories);
  saveCategories();

  state.editingPhraseId = null;
  state.addingCategoryId = null;
  state.selectedOrder = [...snapshot.selectedOrder];
  state.checkedIds = new Set(snapshot.selectedOrder);

  dom.viewSelect.value = snapshot.viewValue;
  state.lastViewValue = snapshot.viewValue;

  dom.includeComparisonCheck.checked = snapshot.includeComparison;
  dom.comparisonInput.disabled = !snapshot.includeComparison;
  dom.refreshPacsDatesBtn.hidden = !snapshot.includeComparison;
  dom.comparisonInput.value = snapshot.comparisonValue;
  state.selectedPacsLabel = snapshot.selectedPacsLabel;

  dom.bulletStyleSelect.value = snapshot.bulletStyle;
  state.lastBulletStyle = snapshot.bulletStyle;

  renderCategories();
  renderPacsDateButtons();
  syncActivePacsDateChip();
  renderReportBulletList();

  if (snapshot.isManuallyEdited) {
    dom.reportOutput.value = snapshot.reportOutputValue;
    state.isManuallyEdited = true;
    dom.manualEditBanner.hidden = false;
  } else {
    dom.reportOutput.value = buildReportText();
    state.isManuallyEdited = false;
    dom.manualEditBanner.hidden = true;
  }

  showToast(snapshot.label ? `↺ 已復原：${snapshot.label}` : "↺ 已復原上一步操作");
}

function resetCategoriesToDefault() {
  if (!window.confirm("確定要將所有片語還原為系統預設值嗎？（新增或修改的片語將會重設）")) {
    return;
  }
  pushUndoSnapshot("還原預設片語庫");
  localStorage.removeItem(STORAGE_KEY_CATEGORIES);
  state.categories = cloneDefaultCategories();
  state.editingPhraseId = null;
  state.addingCategoryId = null;
  applyNormalPreset(false);
  renderCategories();
  updateReportOutput();
  closeSettingsPanel();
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

function addCheckedId(phraseId, insertIndex = null) {
  state.checkedIds.add(phraseId);
  if (state.selectedOrder.includes(phraseId)) return;
  if (typeof insertIndex === "number" && insertIndex >= 0 && insertIndex <= state.selectedOrder.length) {
    state.selectedOrder.splice(insertIndex, 0, phraseId);
  } else {
    state.selectedOrder.push(phraseId);
  }
}

function removeCheckedId(phraseId) {
  state.checkedIds.delete(phraseId);
  const idx = state.selectedOrder.indexOf(phraseId);
  if (idx !== -1) {
    state.selectedOrder.splice(idx, 1);
  }
}

function clearCheckedIds() {
  state.checkedIds.clear();
  state.selectedOrder = [];
}

function applyNormalPreset(shouldRender = true) {
  if (shouldRender) {
    pushUndoSnapshot("套用正常範本");
  }
  clearCheckedIds();
  state.categories.forEach((cat) => {
    cat.phrases.forEach((p) => {
      if (p.defaultChecked) {
        addCheckedId(p.id);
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

  pushUndoSnapshot("新增片語");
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
    handlePhraseToggle(categoryId, newPhrase, true, false);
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

  pushUndoSnapshot("編輯片語");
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

  pushUndoSnapshot("刪除片語");
  cat.phrases = cat.phrases.filter((p) => p.id !== phraseId);
  removeCheckedId(phraseId);
  if (state.editingPhraseId === phraseId) {
    state.editingPhraseId = null;
  }
  saveCategories();
  renderCategories();
  updateReportOutput();
  showToast("已刪除片語");
}

function handlePhraseToggle(categoryId, phrase, isChecked, recordUndo = true) {
  if (recordUndo) {
    pushUndoSnapshot(isChecked ? "勾選片語" : "取消勾選片語");
  }
  if (isChecked) {
    let insertIndex = null;

    // 智慧互斥：同分類下勾選異常時自動取消正常，勾選正常時自動取消異常（並保留原本列點位置）
    if (dom.smartExcludeToggle.checked && (phrase.type === "normal" || phrase.type === "abnormal")) {
      const category = state.categories.find((c) => c.id === categoryId);
      if (category) {
        const oppositeType = phrase.type === "abnormal" ? "normal" : "abnormal";
        const toRemove = [];
        category.phrases.forEach((other) => {
          if (other.type === oppositeType && state.checkedIds.has(other.id)) {
            const idx = state.selectedOrder.indexOf(other.id);
            if (idx !== -1 && (insertIndex === null || idx < insertIndex)) {
              insertIndex = idx;
            }
            toRemove.push(other.id);
          }
        });
        toRemove.forEach((id) => removeCheckedId(id));
      }
    }

    addCheckedId(phrase.id, insertIndex);
  } else {
    removeCheckedId(phrase.id);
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

function getSearchTokens(query) {
  const parts = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return [...new Set(parts)];
}

function matchesSearchTokens(phraseText, catTitle, tokens) {
  if (tokens.length === 0) return true;
  const hayPhrase = phraseText.toLowerCase();
  const hayCat = catTitle.toLowerCase();
  return tokens.every((tok) => hayPhrase.includes(tok) || hayCat.includes(tok));
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function appendHighlightedText(container, text, tokens) {
  if (!tokens || tokens.length === 0) {
    container.textContent = text;
    return;
  }
  const sorted = [...tokens].sort((a, b) => b.length - a.length);
  const regex = new RegExp(`(${sorted.map(escapeRegExp).join("|")})`, "gi");
  const segments = text.split(regex);
  segments.forEach((seg, idx) => {
    if (!seg) return;
    if (idx % 2 === 1) {
      const mark = document.createElement("mark");
      mark.className = "search-highlight";
      mark.textContent = seg;
      container.appendChild(mark);
    } else {
      container.appendChild(document.createTextNode(seg));
    }
  });
}

function clearSearch(focusInput = false) {
  state.searchQuery = "";
  state.kbActiveIndex = -1;
  if (dom.phraseSearchInput) {
    dom.phraseSearchInput.value = "";
    if (focusInput) {
      dom.phraseSearchInput.focus();
    }
  }
  renderCategories();
}

function clearCategorySelections(categoryId) {
  const cat = state.categories.find((c) => c.id === categoryId);
  if (!cat) return;
  const checkedInCat = cat.phrases.filter((p) => state.checkedIds.has(p.id));
  if (checkedInCat.length === 0) return;

  pushUndoSnapshot(`清除 ${cat.title} 已選片語`);
  checkedInCat.forEach((p) => removeCheckedId(p.id));
  renderCategories();
  updateReportOutput();
  showToast(`已清除 ${CATEGORY_SHORT_LABELS[cat.id] || cat.title} 的 ${checkedInCat.length} 項勾選`);
}

function renderCategoryFilterBar() {
  if (!dom.categoryFilterBar) return;
  dom.categoryFilterBar.innerHTML = "";
  const isSearching = getSearchTokens(state.searchQuery).length > 0;
  const totalSelected = state.checkedIds.size;

  const makePill = ({ id, label, count = 0, showCount = false, title = "" }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = state.activeFilter === id;
    btn.className = [
      "filter-pill",
      isActive ? "is-active" : "",
      isSearching && isActive && id !== "all" ? "is-search-bypass" : "",
    ]
      .filter(Boolean)
      .join(" ");
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(isActive));
    if (title) btn.title = title;

    const textSpan = document.createElement("span");
    textSpan.textContent = label;
    btn.appendChild(textSpan);

    if (showCount || count > 0) {
      const badge = document.createElement("span");
      badge.className = "filter-pill-count";
      badge.textContent = String(count);
      btn.appendChild(badge);
    }

    btn.addEventListener("click", () => {
      if (isSearching) {
        state.searchQuery = "";
        dom.phraseSearchInput.value = "";
      }
      state.activeFilter = state.activeFilter === id && id !== "all" ? "all" : id;
      state.kbActiveIndex = -1;
      renderCategories();
    });

    return btn;
  };

  dom.categoryFilterBar.appendChild(makePill({ id: "all", label: "全部" }));
  dom.categoryFilterBar.appendChild(
    makePill({
      id: "selected",
      label: "已勾選",
      count: totalSelected,
      showCount: true,
      title: "僅顯示目前已勾選的片語",
    })
  );

  state.categories.forEach((cat) => {
    const checkedCount = cat.phrases.filter((p) => state.checkedIds.has(p.id)).length;
    const shortLabel = CATEGORY_SHORT_LABELS[cat.id] || cat.title.split(" ")[0];
    dom.categoryFilterBar.appendChild(
      makePill({
        id: cat.id,
        label: shortLabel,
        count: checkedCount,
        title: `僅顯示 ${cat.title}`,
      })
    );
  });
}

function updateKeyboardHighlight(scrollIntoView = true) {
  const entries = state.visiblePhraseEntries;
  const isSearching = getSearchTokens(state.searchQuery).length > 0;

  entries.forEach((entry, idx) => {
    const isActive = idx === state.kbActiveIndex;
    entry.element.classList.toggle("is-kb-active", isActive);
    const existingHint = entry.element.querySelector(".kb-enter-hint");
    if (isActive && isSearching) {
      if (!existingHint) {
        const hint = document.createElement("span");
        hint.className = "kb-enter-hint";
        hint.textContent = "↵";
        entry.element.appendChild(hint);
      }
    } else if (existingHint) {
      existingHint.remove();
    }
  });

  if (scrollIntoView && state.kbActiveIndex >= 0 && entries[state.kbActiveIndex]) {
    entries[state.kbActiveIndex].element.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }
}

function toggleKeyboardActivePhrase() {
  const entries = state.visiblePhraseEntries;
  if (entries.length === 0) return;
  const idx = state.kbActiveIndex >= 0 && state.kbActiveIndex < entries.length ? state.kbActiveIndex : 0;
  const target = entries[idx];
  if (!target) return;

  const willCheck = !state.checkedIds.has(target.phrase.id);
  state.kbActiveIndex = idx;
  handlePhraseToggle(target.categoryId, target.phrase, willCheck);

  if (document.activeElement === dom.phraseSearchInput && state.searchQuery.trim()) {
    dom.phraseSearchInput.select();
  }
}

function renderCategories() {
  closeContextMenu();
  const tokens = getSearchTokens(state.searchQuery);
  const isSearching = tokens.length > 0;

  renderCategoryFilterBar();

  dom.categoriesContainer.innerHTML = "";
  state.visiblePhraseEntries = [];

  state.categories.forEach((cat) => {
    if (!isSearching && state.activeFilter !== "all" && state.activeFilter !== "selected" && state.activeFilter !== cat.id) {
      return;
    }

    const filteredPhrases = cat.phrases.filter((p) => {
      if (isSearching) {
        return matchesSearchTokens(p.en, cat.title, tokens);
      }
      if (state.activeFilter === "selected") {
        return state.checkedIds.has(p.id);
      }
      return true;
    });

    if ((isSearching || state.activeFilter === "selected") && filteredPhrases.length === 0 && state.addingCategoryId !== cat.id) {
      return;
    }

    const checkedInCat = cat.phrases.filter((p) => state.checkedIds.has(p.id)).length;
    const isCollapsed = !isSearching && state.activeFilter === "all" && state.collapsedCategories.has(cat.id) && state.addingCategoryId !== cat.id;

    const card = document.createElement("div");
    card.className = `category-card${isCollapsed ? " is-collapsed" : ""}`;

    // 分類標題列（點擊可折疊）與「+」新增按鈕
    const header = document.createElement("div");
    header.className = "category-header";

    const titleBtn = document.createElement("button");
    titleBtn.type = "button";
    titleBtn.className = "category-title-btn";
    titleBtn.setAttribute("aria-expanded", String(!isCollapsed));
    titleBtn.innerHTML = `
      <span class="category-chevron" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </span>
    `;
    const titleText = document.createElement("span");
    titleText.textContent = cat.title;
    titleBtn.appendChild(titleText);
    titleBtn.addEventListener("click", () => {
      if (state.collapsedCategories.has(cat.id)) {
        state.collapsedCategories.delete(cat.id);
      } else {
        state.collapsedCategories.add(cat.id);
      }
      renderCategories();
    });

    const headerActions = document.createElement("div");
    headerActions.className = "category-header-actions";

    if (checkedInCat > 0) {
      const countBadge = document.createElement("button");
      countBadge.type = "button";
      countBadge.className = "category-count";
      countBadge.textContent = `${checkedInCat} selected ×`;
      countBadge.title = `點擊取消 ${cat.title} 的所有已勾選片語`;
      countBadge.addEventListener("click", (e) => {
        e.stopPropagation();
        clearCategorySelections(cat.id);
      });
      headerActions.appendChild(countBadge);
    }

    const addInCatBtn = document.createElement("button");
    addInCatBtn.type = "button";
    addInCatBtn.className = "btn-cat-add";
    addInCatBtn.textContent = "+";
    addInCatBtn.title = `Add phrase to ${cat.title}`;
    addInCatBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.collapsedCategories.delete(cat.id);
      state.addingCategoryId = state.addingCategoryId === cat.id ? null : cat.id;
      state.editingPhraseId = null;
      renderCategories();
    });
    headerActions.appendChild(addInCatBtn);

    header.appendChild(titleBtn);
    header.appendChild(headerActions);
    card.appendChild(header);

    if (!isCollapsed) {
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

        const typeDot = document.createElement("span");
        typeDot.className = `phrase-type-dot is-${phrase.type || "abnormal"}`;
        typeDot.setAttribute("aria-hidden", "true");

        const content = document.createElement("div");
        content.className = "phrase-content";

        const enEl = document.createElement("div");
        enEl.className = "phrase-en";
        appendHighlightedText(enEl, phrase.en, tokens);
        content.appendChild(enEl);

        // 右鍵開啟 Edit / Delete 選單
        label.addEventListener("contextmenu", (e) => {
          openContextMenu(e, cat.id, phrase.id, label);
        });

        label.appendChild(checkbox);
        label.appendChild(typeDot);
        label.appendChild(content);

        list.appendChild(label);
        state.visiblePhraseEntries.push({ categoryId: cat.id, phrase, element: label });
      });

      card.appendChild(list);
    }

    dom.categoriesContainer.appendChild(card);
  });

  // 更新搜尋列右側狀態（筆數 / 清除鍵 / 快捷鍵提示）
  if (dom.clearSearchBtn && dom.searchMatchCount && dom.searchShortcutHint) {
    dom.clearSearchBtn.hidden = !isSearching;
    dom.searchMatchCount.hidden = !isSearching;
    dom.searchShortcutHint.hidden = isSearching;
    if (isSearching) {
      dom.searchMatchCount.textContent = `${state.visiblePhraseEntries.length} 筆`;
    }
  }

  // 鍵盤導覽高亮索引同步
  if (isSearching) {
    if (state.visiblePhraseEntries.length === 0) {
      state.kbActiveIndex = -1;
    } else if (state.kbActiveIndex < 0 || state.kbActiveIndex >= state.visiblePhraseEntries.length) {
      state.kbActiveIndex = 0;
    }
  } else if (state.kbActiveIndex >= state.visiblePhraseEntries.length) {
    state.kbActiveIndex = -1;
  }
  updateKeyboardHighlight(false);

  // 空狀態提示
  if (state.visiblePhraseEntries.length === 0 && !state.addingCategoryId) {
    const empty = document.createElement("div");
    empty.className = "empty-search-state";
    const msg = document.createElement("div");
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "btn btn-outline btn-sm";

    if (isSearching) {
      msg.textContent = `找不到符合「${state.searchQuery.trim()}」的片語`;
      actionBtn.textContent = "清除搜尋";
      actionBtn.addEventListener("click", () => clearSearch(true));
    } else if (state.activeFilter === "selected") {
      msg.textContent = "目前尚未勾選任何片語";
      actionBtn.textContent = "顯示全部片語";
      actionBtn.addEventListener("click", () => {
        state.activeFilter = "all";
        renderCategories();
      });
    } else {
      msg.textContent = "此分類目前沒有片語";
      actionBtn.textContent = "顯示全部分類";
      actionBtn.addEventListener("click", () => {
        state.activeFilter = "all";
        renderCategories();
      });
    }

    empty.appendChild(msg);
    empty.appendChild(actionBtn);
    dom.categoriesContainer.appendChild(empty);
  }
}

function getSelectedPhraseEntries() {
  const phraseMap = new Map();
  state.categories.forEach((cat) => {
    cat.phrases.forEach((phrase) => {
      phraseMap.set(phrase.id, phrase);
    });
  });

  const entries = [];
  state.selectedOrder.forEach((id) => {
    if (state.checkedIds.has(id) && phraseMap.has(id)) {
      entries.push(phraseMap.get(id));
    }
  });
  return entries;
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

  // 3. 依已選順序（支援拖曳排序）收集片語
  const selectedEntries = getSelectedPhraseEntries();
  const bulletStyle = dom.bulletStyleSelect.value;
  selectedEntries.forEach((phrase, idx) => {
    if (bulletStyle === "number") {
      lines.push(`${idx + 1}. ${phrase.en}`);
    } else {
      lines.push(`${bulletStyle}${phrase.en}`);
    }
  });

  return lines.join("\n");
}

function clearBulletDropIndicators() {
  if (!dom.reportBulletList) return;
  dom.reportBulletList.querySelectorAll(".report-bullet-item").forEach((el) => {
    el.classList.remove("drop-before", "drop-after");
  });
}

function uncheckFromBulletList(phraseId, restoreFocus = false) {
  const prevIdx = state.selectedOrder.indexOf(phraseId);
  if (prevIdx === -1) return;

  pushUndoSnapshot("取消選取列點");
  removeCheckedId(phraseId);
  renderCategories();
  updateReportOutput();

  if (restoreFocus && dom.reportBulletList && !dom.reportBulletList.hidden) {
    const items = dom.reportBulletList.querySelectorAll(".report-bullet-item");
    if (items.length > 0) {
      const nextIdx = Math.min(prevIdx, items.length - 1);
      items[nextIdx].focus();
    }
  }
}

function renderReportBulletList() {
  if (!dom.reportBulletList) return;
  const selectedEntries = getSelectedPhraseEntries();
  dom.reportBulletList.innerHTML = "";

  if (selectedEntries.length === 0) {
    dom.reportBulletList.hidden = true;
    return;
  }

  dom.reportBulletList.hidden = false;
  const bulletStyle = dom.bulletStyleSelect.value;

  selectedEntries.forEach((phrase, idx) => {
    const item = document.createElement("div");
    item.className = "report-bullet-item";
    item.draggable = true;
    item.tabIndex = 0;
    item.dataset.phraseId = phrase.id;
    item.title = "拖曳以調整順序，點選後按 Delete 可取消選取";

    const handle = document.createElement("span");
    handle.className = "report-bullet-handle";
    handle.textContent = "⋮⋮";
    handle.setAttribute("aria-hidden", "true");

    const prefixText = bulletStyle === "number" ? `${idx + 1}. ` : bulletStyle;
    if (prefixText) {
      const prefix = document.createElement("span");
      prefix.className = "report-bullet-prefix";
      prefix.textContent = prefixText;
      item.appendChild(handle);
      item.appendChild(prefix);
    } else {
      item.appendChild(handle);
    }

    const textEl = document.createElement("span");
    textEl.className = "report-bullet-text";
    textEl.textContent = phrase.en;
    item.appendChild(textEl);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "report-bullet-remove";
    removeBtn.textContent = "×";
    removeBtn.title = "取消選取 (Delete)";
    removeBtn.setAttribute("aria-label", `取消選取 ${phrase.en}`);
    removeBtn.draggable = false;
    removeBtn.addEventListener("mousedown", (e) => {
      e.stopPropagation();
    });
    removeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      uncheckFromBulletList(phrase.id, false);
    });
    item.appendChild(removeBtn);

    item.addEventListener("click", () => {
      item.focus();
    });

    item.addEventListener("keydown", (e) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        uncheckFromBulletList(phrase.id, true);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = item.previousElementSibling;
        if (prev && prev.classList.contains("report-bullet-item")) {
          prev.focus();
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = item.nextElementSibling;
        if (next && next.classList.contains("report-bullet-item")) {
          next.focus();
        }
      }
    });

    item.addEventListener("dragstart", (e) => {
      state.draggingBulletId = phrase.id;
      item.classList.add("is-dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", phrase.id);
      }
    });

    item.addEventListener("dragover", (e) => {
      if (!state.draggingBulletId || state.draggingBulletId === phrase.id) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "move";
      }
      clearBulletDropIndicators();
      const rect = item.getBoundingClientRect();
      const isAfter = e.clientY > rect.top + rect.height / 2;
      item.classList.add(isAfter ? "drop-after" : "drop-before");
    });

    item.addEventListener("dragleave", (e) => {
      if (!item.contains(e.relatedTarget)) {
        item.classList.remove("drop-before", "drop-after");
      }
    });

    item.addEventListener("drop", (e) => {
      e.preventDefault();
      const draggedId = state.draggingBulletId || (e.dataTransfer ? e.dataTransfer.getData("text/plain") : "");
      if (!draggedId || draggedId === phrase.id) {
        clearBulletDropIndicators();
        return;
      }

      const fromIdx = state.selectedOrder.indexOf(draggedId);
      const targetIdx = state.selectedOrder.indexOf(phrase.id);
      if (fromIdx === -1 || targetIdx === -1) {
        clearBulletDropIndicators();
        return;
      }

      const rect = item.getBoundingClientRect();
      const isAfter = e.clientY > rect.top + rect.height / 2;

      const nextOrder = [...state.selectedOrder];
      nextOrder.splice(fromIdx, 1);
      const adjustedTargetIdx = nextOrder.indexOf(phrase.id);
      const insertAt = isAfter ? adjustedTargetIdx + 1 : adjustedTargetIdx;
      nextOrder.splice(insertAt, 0, draggedId);

      const orderChanged = nextOrder.some((id, idx) => id !== state.selectedOrder[idx]);
      if (orderChanged) {
        pushUndoSnapshot("調整列點順序");
        state.selectedOrder = nextOrder;
        updateReportOutput();
      }

      state.draggingBulletId = null;
      clearBulletDropIndicators();
    });

    item.addEventListener("dragend", () => {
      state.draggingBulletId = null;
      item.classList.remove("is-dragging");
      clearBulletDropIndicators();
    });

    dom.reportBulletList.appendChild(item);
  });
}

function updateReportOutput() {
  renderReportBulletList();
  const generated = buildReportText();
  dom.reportOutput.value = generated;
  state.isManuallyEdited = false;
  dom.manualEditBanner.hidden = true;
  closeReportAutocomplete();
}

// 報告區手動輸入候選片語 (Autocomplete)
function closeReportAutocomplete() {
  if (!dom.reportAutocomplete) return;
  dom.reportAutocomplete.hidden = true;
  dom.reportAutocomplete.innerHTML = "";
  state.reportAc.items = [];
  state.reportAc.activeIndex = 0;
}

function getTextareaCaretTop(textarea, position) {
  const mirror = document.createElement("div");
  const style = window.getComputedStyle(textarea);
  const props = [
    "boxSizing",
    "width",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "fontStyle",
    "letterSpacing",
    "lineHeight",
    "textTransform",
    "paddingTop",
    "paddingRight",
    "paddingBottom",
    "paddingLeft",
    "borderTopWidth",
    "borderRightWidth",
    "borderBottomWidth",
    "borderLeftWidth",
    "tabSize",
  ];
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.pointerEvents = "none";
  mirror.style.top = "0";
  mirror.style.left = "-9999px";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.wordWrap = "break-word";
  mirror.style.overflow = "hidden";
  props.forEach((p) => {
    mirror.style[p] = style[p];
  });

  const beforeText = textarea.value.slice(0, position);
  mirror.textContent = beforeText;
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);

  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5 || 22;
  const caretBottom = marker.offsetTop + lineHeight - textarea.scrollTop;
  document.body.removeChild(mirror);
  return { caretBottom, lineHeight };
}

function getReportAutocompleteContext() {
  const ta = dom.reportOutput;
  if (!ta) return null;
  if (ta.selectionStart !== ta.selectionEnd) return null;

  const caret = ta.selectionStart;
  const value = ta.value;
  const lineStart = value.lastIndexOf("\n", caret - 1) + 1;
  const nextNewline = value.indexOf("\n", caret);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;

  // 若游標後方同列仍有非空白文字，避免編輯句中時干擾
  if (value.slice(caret, lineEnd).trim().length > 0) return null;

  const lineBeforeCaret = value.slice(lineStart, caret);
  // 擷取行首既有的條列前綴（例如 "- ", "• ", "* ", "1. "）
  const prefixMatch = lineBeforeCaret.match(/^(\s*(?:[-•*]\s+|\d+\.\s+)?)/);
  const prefix = prefixMatch ? prefixMatch[1] : "";
  const rawQuery = lineBeforeCaret.slice(prefix.length);
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return null;

  const lineIndex = value.slice(0, lineStart).split("\n").length - 1;
  return {
    query: trimmed,
    lineStart,
    replaceEnd: caret,
    prefix,
    lineIndex,
  };
}

function findReportAutocompleteCandidates(query) {
  const tokens = getSearchTokens(query);
  if (tokens.length === 0) return [];
  const lowerQuery = query.toLowerCase();
  const firstTok = tokens[0];

  const matches = [];
  state.categories.forEach((cat) => {
    cat.phrases.forEach((phrase) => {
      if (!matchesSearchTokens(phrase.en, cat.title, tokens)) return;
      // 若已完整輸入該片語，不再重複提示
      if (phrase.en.toLowerCase() === lowerQuery) return;
      const lowerPhrase = phrase.en.toLowerCase();
      const startsWith = lowerPhrase.startsWith(firstTok) ? 0 : 1;
      const isChecked = state.checkedIds.has(phrase.id) ? 1 : 0;
      matches.push({
        categoryId: cat.id,
        categoryLabel: CATEGORY_SHORT_LABELS[cat.id] || cat.title.split(" ")[0],
        phrase,
        isChecked: Boolean(isChecked),
        score: startsWith * 10 + isChecked,
      });
    });
  });

  matches.sort((a, b) => a.score - b.score);
  return matches.slice(0, 7);
}

function renderReportAutocompleteHighlight() {
  if (!dom.reportAutocomplete || dom.reportAutocomplete.hidden) return;
  const items = dom.reportAutocomplete.querySelectorAll(".report-ac-item");
  items.forEach((el, idx) => {
    const isActive = idx === state.reportAc.activeIndex;
    el.classList.toggle("is-active", isActive);
    el.setAttribute("aria-selected", String(isActive));
    if (isActive) {
      el.scrollIntoView({ block: "nearest" });
    }
  });
}

function updateReportAutocomplete() {
  if (!dom.reportAutocomplete || document.activeElement !== dom.reportOutput) {
    closeReportAutocomplete();
    return;
  }

  const ctx = getReportAutocompleteContext();
  if (!ctx) {
    closeReportAutocomplete();
    return;
  }

  const candidates = findReportAutocompleteCandidates(ctx.query);
  if (candidates.length === 0) {
    closeReportAutocomplete();
    return;
  }

  const tokens = getSearchTokens(ctx.query);
  state.reportAc = {
    items: candidates,
    activeIndex: 0,
    lineStart: ctx.lineStart,
    replaceEnd: ctx.replaceEnd,
    prefix: ctx.prefix,
    lineIndex: ctx.lineIndex,
  };

  dom.reportAutocomplete.innerHTML = "";

  const list = document.createElement("div");
  list.className = "report-ac-list";

  candidates.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `report-ac-item${idx === 0 ? " is-active" : ""}`;
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", String(idx === 0));

    const dot = document.createElement("span");
    dot.className = `phrase-type-dot is-${item.phrase.type || "abnormal"}`;
    dot.setAttribute("aria-hidden", "true");

    const textEl = document.createElement("span");
    textEl.className = "report-ac-text";
    appendHighlightedText(textEl, item.phrase.en, tokens);

    const meta = document.createElement("span");
    meta.className = "report-ac-meta";

    if (item.isChecked) {
      const checkedTag = document.createElement("span");
      checkedTag.className = "report-ac-checked";
      checkedTag.textContent = "已選";
      meta.appendChild(checkedTag);
    }

    const catTag = document.createElement("span");
    catTag.className = "report-ac-cat";
    catTag.textContent = item.categoryLabel;
    meta.appendChild(catTag);

    btn.appendChild(dot);
    btn.appendChild(textEl);
    btn.appendChild(meta);

    btn.addEventListener("mouseenter", () => {
      state.reportAc.activeIndex = idx;
      renderReportAutocompleteHighlight();
    });
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      applyReportAutocompleteItem(idx);
    });

    list.appendChild(btn);
  });

  const footer = document.createElement("div");
  footer.className = "report-ac-footer";
  footer.innerHTML = `<span>候選片語 (${candidates.length})</span><span>↑↓ 選擇 · Tab / Enter 插入 · Esc 關閉</span>`;

  dom.reportAutocomplete.appendChild(list);
  dom.reportAutocomplete.appendChild(footer);
  dom.reportAutocomplete.hidden = false;

  // 依游標垂直位置定位候選清單
  const { caretBottom } = getTextareaCaretTop(dom.reportOutput, ctx.replaceEnd);
  const taHeight = dom.reportOutput.offsetHeight;
  const clampedTop = Math.max(28, Math.min(caretBottom + 4, taHeight + 4));
  dom.reportAutocomplete.style.top = `${clampedTop}px`;
}

function resolveBulletPrefixForInsert(existingPrefix, lineStart) {
  if (existingPrefix && existingPrefix.trim().length > 0) {
    return existingPrefix;
  }
  // 若所在列位於標頭之後（前面已有空行），自動補上目前設定的條列符號
  const beforeLines = dom.reportOutput.value.slice(0, lineStart).split("\n");
  const hasBlankSeparator = beforeLines.some((l) => l.trim() === "");
  if (!hasBlankSeparator && beforeLines.length <= 2) {
    return existingPrefix || "";
  }
  const bulletStyle = dom.bulletStyleSelect ? dom.bulletStyleSelect.value : "- ";
  if (bulletStyle === "number") {
    const numberedAbove = beforeLines.filter((l) => /^\s*\d+\.\s+/.test(l)).length;
    return `${numberedAbove + 1}. `;
  }
  return bulletStyle;
}

function applyReportAutocompleteItem(index) {
  const item = state.reportAc.items[index];
  if (!item) return;

  const ta = dom.reportOutput;
  const { lineStart, replaceEnd, prefix } = state.reportAc;
  const finalPrefix = resolveBulletPrefixForInsert(prefix, lineStart);
  const insertion = `${finalPrefix}${item.phrase.en}`;

  const before = ta.value.slice(0, lineStart);
  const after = ta.value.slice(replaceEnd);
  ta.value = `${before}${insertion}${after}`;

  const nextCaret = before.length + insertion.length;
  ta.focus();
  ta.setSelectionRange(nextCaret, nextCaret);

  state.isManuallyEdited = true;
  dom.manualEditBanner.hidden = false;
  closeReportAutocomplete();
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
      pushUndoSnapshot("選擇 PACS 舊片日期");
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
    dom.sendReportBtn.textContent = "Send";
  }
}

async function handleSendReportFailure(reason) {
  const text = dom.reportOutput.value;
  if (text.trim()) {
    await writeTextToClipboard(text);
  }
  showToast(`${reason}，已將報告複製至剪貼簿`);
}

async function sendReportViaAhk() {
  const text = dom.reportOutput.value;
  if (!text.trim()) {
    showToast("報告內容為空，無法傳送");
    return;
  }

  // 先將報告文字寫入剪貼簿，確保 AHK 偵測到分頁暗號時能立即讀取完整內容（傳送失敗時亦已備份至剪貼簿）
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
    dom.sendReportBtn.textContent = "Sending...";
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
    handleSendReportFailure("未偵測到 AHK 回應");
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
    handleSendReportFailure(payload.message || "傳送報告失敗");
  }
};

function bindEvents() {
  // 投照與比較欄位變更
  dom.viewSelect.addEventListener("change", () => {
    pushUndoSnapshot("切換投照方式", { viewValue: state.lastViewValue });
    state.lastViewValue = dom.viewSelect.value;
    updateReportOutput();
  });

  dom.includeComparisonCheck.addEventListener("change", () => {
    const isChecked = dom.includeComparisonCheck.checked;
    pushUndoSnapshot("切換 Comparison", { includeComparison: !isChecked });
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

  dom.bulletStyleSelect.addEventListener("change", () => {
    pushUndoSnapshot("切換條列符號", { bulletStyle: state.lastBulletStyle });
    state.lastBulletStyle = dom.bulletStyleSelect.value;
    updateReportOutput();
  });

  // 快速填入比較日期 Chips
  document.querySelectorAll(".chip[data-comp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pushUndoSnapshot("變更比較日期");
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
    pushUndoSnapshot("變更比較日期");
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
    if (state.selectedOrder.length > 0) {
      pushUndoSnapshot("清除全部勾選");
    }
    clearCheckedIds();
    renderCategories();
    updateReportOutput();
    showToast("已清除所有勾選片語");
  });
  dom.resetPhrasesBtn.addEventListener("click", resetCategoriesToDefault);

  // 搜尋過濾與鍵盤快速導覽選擇
  dom.phraseSearchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    state.kbActiveIndex = state.searchQuery.trim() ? 0 : -1;
    renderCategories();
  });

  dom.phraseSearchInput.addEventListener("keydown", (e) => {
    const count = state.visiblePhraseEntries.length;
    if (e.key === "ArrowDown") {
      if (count === 0) return;
      e.preventDefault();
      state.kbActiveIndex = state.kbActiveIndex < 0 ? 0 : (state.kbActiveIndex + 1) % count;
      updateKeyboardHighlight(true);
      return;
    }
    if (e.key === "ArrowUp") {
      if (count === 0) return;
      e.preventDefault();
      state.kbActiveIndex = state.kbActiveIndex <= 0 ? count - 1 : state.kbActiveIndex - 1;
      updateKeyboardHighlight(true);
      return;
    }
    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (count > 0 && (state.searchQuery.trim() || state.kbActiveIndex >= 0)) {
        e.preventDefault();
        toggleKeyboardActivePhrase();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (state.searchQuery) {
        clearSearch(true);
      } else {
        dom.phraseSearchInput.blur();
        state.kbActiveIndex = -1;
        updateKeyboardHighlight(false);
      }
    }
  });

  if (dom.clearSearchBtn) {
    dom.clearSearchBtn.addEventListener("click", () => clearSearch(true));
  }

  // 右側文字框手動編輯偵測與候選片語提示
  dom.reportOutput.addEventListener("input", () => {
    state.isManuallyEdited = true;
    dom.manualEditBanner.hidden = false;
    updateReportAutocomplete();
  });

  dom.reportOutput.addEventListener("keydown", (e) => {
    if (!dom.reportAutocomplete || dom.reportAutocomplete.hidden) return;
    const count = state.reportAc.items.length;
    if (count === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.reportAc.activeIndex = (state.reportAc.activeIndex + 1) % count;
      renderReportAutocompleteHighlight();
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      state.reportAc.activeIndex = (state.reportAc.activeIndex - 1 + count) % count;
      renderReportAutocompleteHighlight();
      return;
    }
    if ((e.key === "Enter" || e.key === "Tab") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      applyReportAutocompleteItem(state.reportAc.activeIndex);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeReportAutocomplete();
    }
  });

  dom.reportOutput.addEventListener("blur", () => {
    closeReportAutocomplete();
  });

  dom.reportOutput.addEventListener("scroll", () => {
    if (dom.reportAutocomplete && !dom.reportAutocomplete.hidden) {
      updateReportAutocomplete();
    }
  });

  dom.reportOutput.addEventListener("click", () => {
    closeReportAutocomplete();
  });

  dom.resyncBtn.addEventListener("click", () => {
    pushUndoSnapshot("重新同步報告");
    updateReportOutput();
    showToast("已依左側勾選重新同步報告");
  });

  // Send 按鈕與快捷鍵 (/ 或 Ctrl+K 搜尋、Ctrl+Z 復原、Ctrl+Enter 複製、Esc 關閉選單)
  dom.sendReportBtn.addEventListener("click", sendReportViaAhk);
  document.addEventListener("keydown", (e) => {
    const activeEl = document.activeElement;
    const isEditableInput =
      activeEl &&
      ((activeEl.tagName === "INPUT" &&
        !["checkbox", "radio", "button", "submit"].includes(activeEl.type)) ||
        activeEl.tagName === "TEXTAREA" ||
        activeEl.isContentEditable);

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      dom.phraseSearchInput.focus();
      dom.phraseSearchInput.select();
      return;
    }
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditableInput) {
      e.preventDefault();
      dom.phraseSearchInput.focus();
      dom.phraseSearchInput.select();
      return;
    }
    if (e.key === "Escape") {
      if (!dom.phraseContextMenu.hidden) {
        closeContextMenu();
        return;
      }
      if (dom.settingsPanel && !dom.settingsPanel.hidden) {
        closeSettingsPanel();
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z") {
      const isTextInput =
        activeEl &&
        ((activeEl.tagName === "INPUT" &&
          !["checkbox", "radio", "button", "submit"].includes(activeEl.type)) ||
          (activeEl.tagName === "TEXTAREA" &&
            (activeEl !== dom.reportOutput || state.isManuallyEdited)) ||
          activeEl.isContentEditable);
      if (!isTextInput) {
        e.preventDefault();
        undoLastAction();
        return;
      }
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

  // 點擊外部、捲動或縮放視窗時自動關閉右鍵選單與設定面板
  document.addEventListener("click", (e) => {
    if (!dom.phraseContextMenu.hidden && !dom.phraseContextMenu.contains(e.target)) {
      closeContextMenu();
    }
    if (dom.settingsPanel && !dom.settingsPanel.hidden && !dom.settingsWrapper.contains(e.target)) {
      closeSettingsPanel();
    }
  });
  document.addEventListener("contextmenu", (e) => {
    if (!e.target.closest(".phrase-item")) {
      closeContextMenu();
    }
  });
  window.addEventListener("scroll", closeContextMenu, true);
  window.addEventListener("resize", closeContextMenu);

  // 設定面板切換與主題切換
  dom.settingsToggleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeContextMenu();
    toggleSettingsPanel();
  });

  dom.themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "light" : "dark");
  });

  // 頂部標題列隱藏 / 顯示切換
  if (dom.hideHeaderBtn) {
    dom.hideHeaderBtn.addEventListener("click", () => setHeaderHidden(true));
  }
  if (dom.showHeaderBtn) {
    dom.showHeaderBtn.addEventListener("click", () => setHeaderHidden(false));
  }

  // 左右欄位寬度拖曳調整
  initWorkspaceResizer();
}

document.addEventListener("DOMContentLoaded", init);
