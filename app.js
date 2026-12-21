// 放射科結構化報告助手 - 核心邏輯（支援 CXR、KUB、CT、MRI 及自訂檢查）
// 內建檢查模板 (DEFAULT_EXAMS, MODALITY_OPTIONS) 定義於 templates.js

const DEFAULT_CATEGORIES =
  typeof DEFAULT_EXAMS !== "undefined" && Array.isArray(DEFAULT_EXAMS) && DEFAULT_EXAMS[0]
    ? DEFAULT_EXAMS[0].categories
    : [];

const STORAGE_KEY_EXAMS = "rad_exams_data_v1";
const STORAGE_KEY_ACTIVE_EXAM = "rad_active_exam_v1";
const STORAGE_KEY_CATEGORIES = "cxr_categories_data_v2";
const STORAGE_KEY_THEME = "cxr_report_theme_v1";
const STORAGE_KEY_HEADER_HIDDEN = "cxr_header_hidden_v1";
const STORAGE_KEY_SPLIT_RATIO = "cxr_split_ratio_v1";
const STORAGE_KEY_USE_PHRASE_TITLE = "cxr_use_phrase_title_v1";
const STORAGE_KEY_LINE_WRAP_WIDTH = "cxr_report_line_wrap_width_v1";
const STORAGE_KEY_PICKLIST_GROUPS = "cxr_picklist_groups_v1";
const STORAGE_KEY_BULLET_STYLE = "cxr_bullet_style_v1";
const STORAGE_KEY_SMART_EXCLUDE = "cxr_smart_exclude_v1";
const STORAGE_KEY_REPORT_SYNC_MODE = "cxr_report_sync_mode_v1";
const STORAGE_KEY_IMPRESSION_HEADING = "rad_impression_heading_v1";
const LIVE_SYNC_ENDPOINT = "http://127.0.0.1:27182/sync";
const STORAGE_KEY_LOCAL_UPDATED_AT = "cxr_local_updated_at_v1";
const STORAGE_KEY_GIST_TOKEN = "cxr_gist_token_v1";
const STORAGE_KEY_GIST_ID = "cxr_gist_id_v1";
const STORAGE_KEY_GIST_AUTO_SYNC = "cxr_gist_auto_sync_v1";
const STORAGE_KEY_GIST_LAST_SYNC = "cxr_gist_last_sync_v1";
const GIST_SETTINGS_FILENAME = "cxr-report-settings.json";
const GIST_SETTINGS_DESCRIPTION = "Radiology Report Builder - Cloud Settings & Exam Templates";
const DEFAULT_SPLIT_RATIO = 54.5;
const DEFAULT_LINE_WRAP_WIDTH = 81;
const BASE_DOC_TITLE = "放射科結構化報告助手 | Radiology Report Builder";
// 保留 CXR_ 前綴以完全相容現有 AutoHotkey 腳本 (fetch_pacs_dates.ahk / send_report.ahk)
const PACS_SECRET_PREFIX = "CXR_PACS_FETCH";
const SEND_REPORT_SECRET_PREFIX = "CXR_SEND_REPORT";
const MAX_UNDO_HISTORY = 50;

const DEFAULT_STRUCTURED_CONFIG = {
  showDividerBanner: true,
  dividerText: "Other details are mentioned as followings:",
  dividerLength: 74,
  findingsHeading: "Imaging findings :",
  defaultNormalText: "Unremarkable",
  comparisonDefault: "not available",
  itemBullet: "  - ",
};

const CATEGORY_SHORT_LABELS = {
  lung: "Lung",
  pleura: "Pleura",
  heart: "Heart",
  bone: "Bone",
  lines: "Devices",
};

const DEFAULT_PICKLIST_GROUPS = [
  { id: "side", name: "side", options: ["right", "left", "bilateral"], multi: false },
  { id: "lobe", name: "lobe", options: ["RUL", "RML", "RLL", "LUL", "LLL"], multi: true },
  {
    id: "zone",
    name: "zone",
    options: [
      "right upper lung zone",
      "right middle lung zone",
      "right lower lung zone",
      "left upper lung zone",
      "left lower lung zone",
      "bilateral lower lung zones",
    ],
    multi: true,
  },
  { id: "cert", name: "cert", options: ["probably", "likely", "consistent with", "favor", "suspect"], multi: false },
  { id: "severity", name: "severity", options: ["mild", "moderate", "marked"], multi: false },
  { id: "change", name: "change", options: ["stable", "mildly improved", "progressed", "newly developed"], multi: false },
];

function clonePicklistGroups(groups) {
  return (groups || []).map((g, idx) => ({
    id: g.id || `grp_${Date.now()}_${idx}`,
    name: String(g.name || "").trim(),
    options: Array.isArray(g.options) ? g.options.map((o) => String(o).trim()).filter(Boolean) : [],
    multi: Boolean(g.multi),
  }));
}

function loadPicklistGroups() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PICKLIST_GROUPS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const cleaned = clonePicklistGroups(parsed).filter((g) => g.name && g.options.length > 0);
        if (cleaned.length > 0) {
          state.picklistGroups = cleaned;
          return;
        }
      }
    }
  } catch (err) {
    console.warn("讀取快捷變數群組失敗，使用預設群組:", err);
  }
  state.picklistGroups = clonePicklistGroups(DEFAULT_PICKLIST_GROUPS);
}

function savePicklistGroups() {
  try {
    localStorage.setItem(STORAGE_KEY_PICKLIST_GROUPS, JSON.stringify(state.picklistGroups));
    notifyLocalDataChanged();
  } catch (err) {
    console.warn("儲存快捷變數群組失敗:", err);
  }
}

function getPicklistGroupByName(name) {
  const lower = String(name || "").toLowerCase();
  const list = state.picklistGroups && state.picklistGroups.length > 0 ? state.picklistGroups : DEFAULT_PICKLIST_GROUPS;
  const direct = list.find((g) => g.name.toLowerCase() === lower);
  if (direct) return direct;
  if (lower === "certainty") {
    return list.find((g) => g.name.toLowerCase() === "cert") || null;
  }
  return null;
}

function capitalizeFirstChar(str) {
  if (!str) return str;
  if (/^[A-Z]{2,}/.test(str)) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatFieldValues(options, selectedIndices) {
  const sorted = [...new Set(selectedIndices)]
    .filter((i) => typeof i === "number" && i >= 0 && i < options.length)
    .sort((a, b) => a - b);
  const picked = (sorted.length > 0 ? sorted : [0]).map((i) => options[i]);
  if (picked.length === 1) return picked[0];
  if (picked.length === 2) return `${picked[0]} and ${picked[1]}`;
  return `${picked.slice(0, -1).join(", ")}, and ${picked[picked.length - 1]}`;
}

function resolvePicklistToken(inner) {
  const trimmed = String(inner || "").trim();
  if (!trimmed) return null;
  if (trimmed.includes("|")) {
    const isMulti = trimmed.startsWith("+");
    const body = isMulti ? trimmed.slice(1) : trimmed;
    const opts = body
      .split("|")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return opts.length >= 2 ? { options: opts, multi: isMulti } : null;
  }
  const group = getPicklistGroupByName(trimmed);
  if (!group || group.options.length === 0) return null;
  const startsUpper = /^[A-Z]/.test(trimmed);
  const opts = startsUpper ? group.options.map(capitalizeFirstChar) : [...group.options];
  return { options: opts, multi: Boolean(group.multi) };
}

function parsePhraseTemplate(rawText, prevFields = null) {
  const source = String(rawText || "");
  const regex = /\{([^{}]+)\}|(_{3,})/g;
  const segments = [];
  const fields = [];
  let lastIdx = 0;
  let fieldSeq = 0;
  let match;

  while ((match = regex.exec(source)) !== null) {
    const isBlankToken = Boolean(match[2]);
    let resolved = null;
    if (!isBlankToken) {
      resolved = resolvePicklistToken(match[1]);
      if (!resolved) continue;
    }

    if (match.index > lastIdx) {
      segments.push({ type: "text", text: source.slice(lastIdx, match.index) });
    }

    const fieldId = `fld_${fieldSeq}`;

    if (isBlankToken) {
      const placeholder = match[2];
      const prev = Array.isArray(prevFields) ? prevFields[fieldSeq] : null;
      const inheritedVal =
        prev && prev.kind === "blank" && typeof prev.value === "string" && prev.value.length > 0
          ? prev.value
          : placeholder;
      fields.push({
        id: fieldId,
        kind: "blank",
        placeholder,
        options: [],
        multi: false,
        selectedIndices: [0],
        selectedIndex: 0,
        value: inheritedVal,
      });
      segments.push({ type: "field", fieldId });
      fieldSeq += 1;
      lastIdx = regex.lastIndex;
      continue;
    }

    const { options, multi } = resolved;
    const findOptionIdx = (val) => {
      if (typeof val !== "string") return -1;
      const exact = options.indexOf(val);
      if (exact !== -1) return exact;
      const lower = val.toLowerCase();
      return options.findIndex((opt) => opt.toLowerCase() === lower);
    };

    let selectedIndices = [0];
    if (Array.isArray(prevFields) && prevFields[fieldSeq]) {
      const prev = prevFields[fieldSeq];
      if (Array.isArray(prev.selectedIndices) && prev.selectedIndices.length > 0 && prev.kind !== "blank") {
        const mapped = prev.selectedIndices
          .map((i) => (prev.options && prev.options[i] !== undefined ? findOptionIdx(prev.options[i]) : i))
          .filter((i) => i >= 0 && i < options.length);
        if (mapped.length > 0) {
          selectedIndices = multi ? [...new Set(mapped)].sort((a, b) => a - b) : [mapped[0]];
        }
      } else {
        const matchIdx = findOptionIdx(prev.value);
        if (matchIdx !== -1) {
          selectedIndices = [matchIdx];
        } else if (typeof prev.selectedIndex === "number" && prev.selectedIndex >= 0 && prev.selectedIndex < options.length) {
          selectedIndices = [prev.selectedIndex];
        }
      }
    }

    const field = {
      id: fieldId,
      kind: "picklist",
      placeholder: "",
      options,
      multi,
      selectedIndices,
      selectedIndex: selectedIndices[0],
      value: formatFieldValues(options, selectedIndices),
    };
    fields.push(field);
    segments.push({ type: "field", fieldId });
    fieldSeq += 1;
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < source.length) {
    segments.push({ type: "text", text: source.slice(lastIdx) });
  }

  const resolvedText = renderTemplateSegments(segments, fields);
  return {
    resolvedText,
    fields,
    templateSegments: fields.length > 0 ? segments : null,
  };
}

function renderTemplateSegments(segments, fields) {
  if (!Array.isArray(segments) || segments.length === 0) return "";
  const fieldMap = new Map((fields || []).map((f) => [f.id, f.value]));
  return segments
    .map((seg) => (seg.type === "field" ? fieldMap.get(seg.fieldId) ?? "" : seg.text))
    .join("");
}

function getPhraseSearchableText(phrase) {
  const en = String(phrase.en || "");
  const parsed = parsePhraseTemplate(en);
  if (parsed.fields.length === 0) return en;
  const allOptions = parsed.fields.flatMap((f) => f.options).join(" ");
  return `${en} ${allOptions}`;
}

// 應用程式狀態
const state = {
  exams: [],
  activeExamId: "cxr",
  examModalMode: "add", // "add" | "edit"
  examModalDraftCategories: [],
  categories: [],
  picklistGroups: [],
  picklistDraftGroups: [],
  checkedIds: new Set(),
  selectedOrder: [], // 已勾選片語的顯示順序（支援拖曳調整）
  reportHeaderText: "",
  reportBlocks: [], // [{ id, phraseId, text }]
  selectedBlockIds: new Set(),
  lastSelectedBlockId: null,
  draggingBlockIds: [],
  undoStack: [],
  lastViewValue: "",
  lastBulletStyle: "",
  searchQuery: "",
  activeFilter: "all", // "all" | "selected" | categoryId
  isConfigCollapsed: true,
  isImpressionMode: false,
  impressionBlocks: [], // [{ id, sourceBlockId, categoryId, text, textEditedManually }]
  selectedImpressionIds: new Set(),
  lastSelectedImpressionId: null,
  dismissedImpressionSourceIds: new Set(),
  draggingImpressionBlockIds: [],
  includeImpressionHeading: true,
  collapsedCategories: new Set(),
  kbActiveIndex: -1,
  visiblePhraseEntries: [], // [{ categoryId, phrase, element }]
  reportAc: {
    items: [],
    activeIndex: 0,
    blockId: null,
    inputEl: null,
  },
  isManuallyEdited: false,
  editingPhraseId: null, // 正在編輯的片語 ID
  addingCategoryId: null, // 正在分類內新增片語的分類 ID
  draggingPhrase: null, // 正在拖曳排序的片語 { categoryId, phraseId }
  contextTarget: null, // 右鍵選單目標 { categoryId, phraseId, element }
  pacsDates: [], // 從 INFINITT PACS 擷取的舊片清單 [{ date, exam, label }]
  selectedPacsLabel: null,
  activePacsReqId: null,
  pacsPollTimer: null,
  pacsPollAttempts: 0,
  activeSendReqId: null,
  sendPollTimer: null,
  sendPollAttempts: 0,
  reportSyncMode: "send", // "send" | "live"
  liveSync: {
    timer: null,
    inFlight: false,
    pendingText: null,
    lastSyncedText: null,
    status: "idle", // idle | syncing | synced | error
    message: "",
  },
  cloudSync: {
    token: "",
    gistId: "",
    autoSync: true,
    lastSyncAt: "",
    status: "disconnected", // disconnected | connected | syncing | error
    message: "",
    timer: null,
    inFlight: false,
    suppressAutoSync: false,
  },
};

// DOM 元素參照
const dom = {
  appSubtitle: document.getElementById("appSubtitle"),
  examTabsContainer: document.getElementById("examTabsContainer"),
  editCurrentExamBtn: document.getElementById("editCurrentExamBtn"),
  addExamBtn: document.getElementById("addExamBtn"),
  addCategoryBtn: document.getElementById("addCategoryBtn"),
  configCard: document.getElementById("configCard"),
  configCollapseToggleBtn: document.getElementById("configCollapseToggleBtn"),
  configSummaryText: document.getElementById("configSummaryText"),
  configCollapseLabel: document.getElementById("configCollapseLabel"),
  configCardBody: document.getElementById("configCardBody"),
  viewSelectLabel: document.getElementById("viewSelectLabel"),
  techniqueFieldGroup: document.getElementById("techniqueFieldGroup"),
  techniqueInput: document.getElementById("techniqueInput"),
  compNoneChipBtn: document.getElementById("compNoneChipBtn"),
  examModal: document.getElementById("examModal"),
  examModalTitle: document.getElementById("examModalTitle"),
  examModalSubtitle: document.getElementById("examModalSubtitle"),
  closeExamModalBtn: document.getElementById("closeExamModalBtn"),
  examCloneSourceRow: document.getElementById("examCloneSourceRow"),
  examCloneSourceSelect: document.getElementById("examCloneSourceSelect"),
  examNameInput: document.getElementById("examNameInput"),
  examModalitySelect: document.getElementById("examModalitySelect"),
  examFullNameInput: document.getElementById("examFullNameInput"),
  examComparisonPrefixInput: document.getElementById("examComparisonPrefixInput"),
  examLayoutModeRow: document.getElementById("examLayoutModeRow"),
  examLayoutModeSelect: document.getElementById("examLayoutModeSelect"),
  examStructuredOptionsBox: document.getElementById("examStructuredOptionsBox"),
  examDefaultNormalInput: document.getElementById("examDefaultNormalInput"),
  examShowDividerCheck: document.getElementById("examShowDividerCheck"),
  examTechniquesTextarea: document.getElementById("examTechniquesTextarea"),
  examViewsTextarea: document.getElementById("examViewsTextarea"),
  examAddCategoryRowBtn: document.getElementById("examAddCategoryRowBtn"),
  examCategoriesEditorList: document.getElementById("examCategoriesEditorList"),
  examDefaultPhrasesField: document.getElementById("examDefaultPhrasesField"),
  examDefaultPhrasesList: document.getElementById("examDefaultPhrasesList"),
  examSyncCurrentCheckedBtn: document.getElementById("examSyncCurrentCheckedBtn"),
  examClearDefaultsBtn: document.getElementById("examClearDefaultsBtn"),
  duplicateExamBtn: document.getElementById("duplicateExamBtn"),
  deleteExamBtn: document.getElementById("deleteExamBtn"),
  cancelExamModalBtn: document.getElementById("cancelExamModalBtn"),
  saveExamModalBtn: document.getElementById("saveExamModalBtn"),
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
  lineWrapWidthInput: document.getElementById("lineWrapWidthInput"),
  reportSyncModeSelect: document.getElementById("reportSyncModeSelect"),
  liveSyncStatusBtn: document.getElementById("liveSyncStatusBtn"),
  liveSyncStatusLabel: document.getElementById("liveSyncStatusLabel"),
  reportEditor: document.getElementById("reportEditor"),
  reportAutocomplete: document.getElementById("reportAutocomplete"),
  toggleImpressionModeBtn: document.getElementById("toggleImpressionModeBtn"),
  impressionIconOpen: document.getElementById("impressionIconOpen"),
  impressionIconBack: document.getElementById("impressionIconBack"),
  impressionHasContentDot: document.getElementById("impressionHasContentDot"),
  impressionPanel: document.getElementById("impressionPanel"),
  impressionEditor: document.getElementById("impressionEditor"),
  impSelectionBar: document.getElementById("impSelectionBar"),
  impSelectionCount: document.getElementById("impSelectionCount"),
  moveImpSelectedUpBtn: document.getElementById("moveImpSelectedUpBtn"),
  moveImpSelectedDownBtn: document.getElementById("moveImpSelectedDownBtn"),
  deleteImpSelectedBtn: document.getElementById("deleteImpSelectedBtn"),
  clearImpSelectionBtn: document.getElementById("clearImpSelectionBtn"),
  wrapImpressionBtn: document.getElementById("wrapImpressionBtn"),
  importAbnormalToImpressionBtn: document.getElementById("importAbnormalToImpressionBtn"),
  clearImpressionBtn: document.getElementById("clearImpressionBtn"),
  blockSelectionBar: document.getElementById("blockSelectionBar"),
  blockSelectionCount: document.getElementById("blockSelectionCount"),
  moveSelectedUpBtn: document.getElementById("moveSelectedUpBtn"),
  moveSelectedDownBtn: document.getElementById("moveSelectedDownBtn"),
  deleteSelectedBlocksBtn: document.getElementById("deleteSelectedBlocksBtn"),
  clearBlockSelectionBtn: document.getElementById("clearBlockSelectionBtn"),
  manualEditBanner: document.getElementById("manualEditBanner"),
  resyncBtn: document.getElementById("resyncBtn"),
  wrapReportBtn: document.getElementById("wrapReportBtn"),
  sendReportBtn: document.getElementById("sendReportBtn"),
  presetNormalBtn: document.getElementById("presetNormalBtn"),
  clearAllBtn: document.getElementById("clearAllBtn"),
  openCloudSyncModalBtn: document.getElementById("openCloudSyncModalBtn"),
  settingsSyncBadge: document.getElementById("settingsSyncBadge"),
  openPicklistModalBtn: document.getElementById("openPicklistModalBtn"),
  resetPhrasesBtn: document.getElementById("resetPhrasesBtn"),
  picklistModal: document.getElementById("picklistModal"),
  picklistModalBody: document.getElementById("picklistModalBody"),
  closePicklistModalBtn: document.getElementById("closePicklistModalBtn"),
  addPicklistGroupBtn: document.getElementById("addPicklistGroupBtn"),
  resetPicklistGroupsBtn: document.getElementById("resetPicklistGroupsBtn"),
  cancelPicklistModalBtn: document.getElementById("cancelPicklistModalBtn"),
  savePicklistModalBtn: document.getElementById("savePicklistModalBtn"),
  cloudSyncModal: document.getElementById("cloudSyncModal"),
  closeCloudSyncModalBtn: document.getElementById("closeCloudSyncModalBtn"),
  cloudSyncStatusBox: document.getElementById("cloudSyncStatusBox"),
  cloudSyncStatusText: document.getElementById("cloudSyncStatusText"),
  cloudGistLink: document.getElementById("cloudGistLink"),
  gistTokenInput: document.getElementById("gistTokenInput"),
  toggleGistTokenVisBtn: document.getElementById("toggleGistTokenVisBtn"),
  gistIdInput: document.getElementById("gistIdInput"),
  gistAutoSyncCheck: document.getElementById("gistAutoSyncCheck"),
  connectCloudSyncBtn: document.getElementById("connectCloudSyncBtn"),
  pushCloudSyncBtn: document.getElementById("pushCloudSyncBtn"),
  pullCloudSyncBtn: document.getElementById("pullCloudSyncBtn"),
  disconnectCloudSyncBtn: document.getElementById("disconnectCloudSyncBtn"),
  exportSettingsJsonBtn: document.getElementById("exportSettingsJsonBtn"),
  importSettingsJsonBtn: document.getElementById("importSettingsJsonBtn"),
  importSettingsFileInput: document.getElementById("importSettingsFileInput"),
  phraseSearchInput: document.getElementById("phraseSearchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  searchMatchCount: document.getElementById("searchMatchCount"),
  searchShortcutHint: document.getElementById("searchShortcutHint"),
  categoryFilterBar: document.getElementById("categoryFilterBar"),
  smartExcludeToggle: document.getElementById("smartExcludeToggle"),
  usePhraseTitleToggle: document.getElementById("usePhraseTitleToggle"),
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
  ctxMoveUpBtn: document.getElementById("ctxMoveUpBtn"),
  ctxMoveDownBtn: document.getElementById("ctxMoveDownBtn"),
  ctxDeleteBtn: document.getElementById("ctxDeleteBtn"),
  toast: document.getElementById("toast"),
};

let toastTimer = null;

function init() {
  state.cloudSync.suppressAutoSync = true;
  loadTheme();
  loadHeaderVisibility();
  loadSplitRatio();
  loadUsePhraseTitlePreference();
  loadLineWrapWidthPreference();
  loadBulletStylePreference();
  loadSmartExcludePreference();
  loadReportSyncModePreference();
  loadImpressionHeadingPreference();
  loadPicklistGroups();
  loadExams();
  loadActiveExamId();
  syncActiveExamUI();
  loadCloudSyncConfig();
  state.cloudSync.suppressAutoSync = false;
  applyNormalPreset(false);
  state.lastViewValue = dom.viewSelect.value;
  state.lastBulletStyle = dom.bulletStyleSelect.value;
  bindEvents();
  renderExamTabs();
  renderCategories();
  updateReportOutput();
  checkCloudSyncOnStartup();
}

function loadBulletStylePreference() {
  if (!dom.bulletStyleSelect) return;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_BULLET_STYLE);
    if (saved !== null) {
      const hasOpt = Array.from(dom.bulletStyleSelect.options).some((o) => o.value === saved);
      if (hasOpt) dom.bulletStyleSelect.value = saved;
    }
  } catch (err) {
    console.warn("讀取條列符號設定失敗:", err);
  }
}

function saveBulletStylePreference(val) {
  try {
    localStorage.setItem(STORAGE_KEY_BULLET_STYLE, String(val));
    notifyLocalDataChanged();
  } catch (err) {
    console.warn("儲存條列符號設定失敗:", err);
  }
}

function loadSmartExcludePreference() {
  if (!dom.smartExcludeToggle) return;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_SMART_EXCLUDE);
    if (saved !== null) {
      dom.smartExcludeToggle.checked = saved === "true";
    }
  } catch (err) {
    console.warn("讀取智慧互斥設定失敗:", err);
  }
}

function saveSmartExcludePreference(enabled) {
  try {
    localStorage.setItem(STORAGE_KEY_SMART_EXCLUDE, String(Boolean(enabled)));
    notifyLocalDataChanged();
  } catch (err) {
    console.warn("儲存智慧互斥設定失敗:", err);
  }
}

function loadReportSyncModePreference() {
  let mode = "send";
  try {
    const saved = localStorage.getItem(STORAGE_KEY_REPORT_SYNC_MODE);
    if (saved === "live" || saved === "send") {
      mode = saved;
    }
  } catch (err) {
    console.warn("讀取報告傳送模式失敗:", err);
  }
  applyReportSyncMode(mode, false);
}

function applyReportSyncMode(mode, persist = true) {
  const safeMode = mode === "live" ? "live" : "send";
  state.reportSyncMode = safeMode;
  if (dom.reportSyncModeSelect) {
    dom.reportSyncModeSelect.value = safeMode;
  }
  if (dom.sendReportBtn) {
    dom.sendReportBtn.hidden = safeMode === "live";
  }
  if (dom.liveSyncStatusBtn) {
    dom.liveSyncStatusBtn.hidden = safeMode !== "live";
  }
  if (safeMode !== "live") {
    if (state.liveSync.timer) {
      clearTimeout(state.liveSync.timer);
      state.liveSync.timer = null;
    }
  } else {
    state.liveSync.lastSyncedText = null;
    updateLiveSyncStatusUI("idle", "即時同步待命中");
    if (persist) {
      scheduleLiveReportSync(true);
    }
  }
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY_REPORT_SYNC_MODE, safeMode);
      notifyLocalDataChanged();
    } catch (err) {
      console.warn("儲存報告傳送模式失敗:", err);
    }
  }
}

function updateLiveSyncStatusUI(status, message) {
  state.liveSync.status = status;
  state.liveSync.message = message;
  if (!dom.liveSyncStatusBtn || !dom.liveSyncStatusLabel) return;
  dom.liveSyncStatusBtn.classList.remove("is-synced", "is-syncing", "is-error");
  if (status === "synced") {
    dom.liveSyncStatusBtn.classList.add("is-synced");
  } else if (status === "syncing") {
    dom.liveSyncStatusBtn.classList.add("is-syncing");
  } else if (status === "error") {
    dom.liveSyncStatusBtn.classList.add("is-error");
  }
  dom.liveSyncStatusLabel.textContent = message;
}

function scheduleLiveReportSync(immediate = false) {
  if (state.reportSyncMode !== "live") return;
  if (state.liveSync.timer) {
    clearTimeout(state.liveSync.timer);
    state.liveSync.timer = null;
  }
  const delay = immediate ? 0 : 220;
  state.liveSync.timer = setTimeout(() => {
    state.liveSync.timer = null;
    performLiveReportSync(immediate);
  }, delay);
}

async function performLiveReportSync(force = false) {
  if (state.reportSyncMode !== "live") return;
  const text = getReportOutputText();
  if (!force && text === state.liveSync.lastSyncedText && state.liveSync.status === "synced") {
    return;
  }

  if (state.liveSync.inFlight) {
    state.liveSync.pendingText = text;
    return;
  }

  state.liveSync.inFlight = true;
  state.liveSync.pendingText = null;
  updateLiveSyncStatusUI("syncing", "即時同步中...");

  try {
    const resp = await fetch(LIVE_SYNC_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      body: text,
    });
    const data = await resp.json();
    if (data && data.ok) {
      state.liveSync.lastSyncedText = text;
      const nowStr = formatSyncTimestamp(new Date().toISOString());
      updateLiveSyncStatusUI("synced", `已即時同步 ${nowStr}`);
    } else {
      updateLiveSyncStatusUI("error", (data && data.message) || "同步失敗（未找到 chk060）");
    }
  } catch {
    updateLiveSyncStatusUI("error", "未偵測到 live_sync_report.ahk");
  } finally {
    state.liveSync.inFlight = false;
    if (state.liveSync.pendingText !== null && state.reportSyncMode === "live") {
      const nextText = state.liveSync.pendingText;
      state.liveSync.pendingText = null;
      if (nextText !== state.liveSync.lastSyncedText) {
        performLiveReportSync(false);
      }
    }
  }
}

function clampLineWrapWidth(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num) || num < 0) return DEFAULT_LINE_WRAP_WIDTH;
  if (num === 0) return 0;
  return Math.max(20, Math.min(200, num));
}

function getLineWrapWidth() {
  if (!dom.lineWrapWidthInput) return DEFAULT_LINE_WRAP_WIDTH;
  const raw = dom.lineWrapWidthInput.value.trim();
  if (raw === "") return 0;
  return clampLineWrapWidth(raw);
}

function loadImpressionHeadingPreference() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_IMPRESSION_HEADING);
    if (saved !== null) {
      state.includeImpressionHeading = saved === "true";
    }
  } catch (err) {
    console.warn("讀取 Impression 標題設定失敗:", err);
  }
  if (dom.includeImpressionHeadingCheck) {
    dom.includeImpressionHeadingCheck.checked = state.includeImpressionHeading;
  }
}

function saveImpressionHeadingPreference(enabled) {
  state.includeImpressionHeading = Boolean(enabled);
  try {
    localStorage.setItem(STORAGE_KEY_IMPRESSION_HEADING, String(state.includeImpressionHeading));
  } catch (err) {
    console.warn("儲存 Impression 標題設定失敗:", err);
  }
}

function hasNonEmptyImpression() {
  return state.impressionBlocks.some((b) => b.text.trim().length > 0);
}

function updateImpressionUI() {
  const structured = isStructuredExam();
  const inImpMode = structured && state.isImpressionMode;
  if (dom.toggleImpressionModeBtn) {
    dom.toggleImpressionModeBtn.hidden = !structured;
    dom.toggleImpressionModeBtn.classList.toggle("is-active", inImpMode);
    dom.toggleImpressionModeBtn.setAttribute("aria-pressed", String(inImpMode));
    dom.toggleImpressionModeBtn.title = inImpMode
      ? "返回片語選單"
      : "切換至 Impression 編輯模式（折疊左側片語欄，報告移至左側、Impression 顯示於右側）";
  }
  if (dom.impressionIconOpen && dom.impressionIconBack) {
    dom.impressionIconOpen.hidden = inImpMode;
    dom.impressionIconBack.hidden = !inImpMode;
  }
  if (dom.impressionHasContentDot) {
    dom.impressionHasContentDot.hidden = !(structured && !inImpMode && hasNonEmptyImpression());
  }
  if (!structured && state.isImpressionMode) {
    setImpressionMode(false);
  }
}

function setImpressionMode(enabled) {
  const structured = isStructuredExam();
  const next = Boolean(enabled) && structured;
  state.isImpressionMode = next;

  if (dom.workspace) {
    dom.workspace.classList.toggle("is-impression-mode", next);
  }
  if (dom.impressionPanel) {
    dom.impressionPanel.hidden = !next;
  }
  updateImpressionUI();
  if (next) {
    syncAutoImpressionFromFindings(false);
    renderImpressionEditor();
  }
  requestAnimationFrame(() => resizeAllReportTextareas());
}

function getImpressionBodyMaxWidth(widthOverride = null) {
  const maxWidth = widthOverride !== null ? widthOverride : getLineWrapWidth();
  const bullet = getStructuredConfig().itemBullet || "  - ";
  return maxWidth > 0 ? Math.max(10, maxWidth - getDisplayWidth(bullet)) : 0;
}

function createEmptyImpressionBlock() {
  return {
    id: `imp_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sourceBlockId: null,
    categoryId: null,
    text: "",
    textEditedManually: true,
  };
}

function findPhraseById(phraseId) {
  if (!phraseId) return null;
  for (const cat of state.categories) {
    const found = cat.phrases.find((p) => p.id === phraseId);
    if (found) return found;
  }
  return null;
}

function getOrderedStructuredFindingEntries() {
  const validCatIds = new Set(state.categories.map((c) => c.id));
  const lastCatId = state.categories.length > 0 ? state.categories[state.categories.length - 1].id : null;
  const blocksByCat = new Map();
  state.categories.forEach((c) => blocksByCat.set(c.id, []));

  state.reportBlocks.forEach((block) => {
    const joined = block.text
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join(" ");
    if (!joined) return;
    const targetCatId =
      block.categoryId && validCatIds.has(block.categoryId)
        ? block.categoryId
        : findCategoryIdForPhrase(block.phraseId) || lastCatId;
    if (targetCatId && blocksByCat.has(targetCatId)) {
      const phrase = findPhraseById(block.phraseId);
      let impSummary = joined;
      if (phrase && typeof phrase.impression === "string" && phrase.impression.trim()) {
        const parsedImp = parsePhraseTemplate(phrase.impression.trim(), block.fields || null);
        if (parsedImp.resolvedText.trim()) {
          impSummary = capitalizeFirstChar(parsedImp.resolvedText.trim());
        }
      }
      blocksByCat.get(targetCatId).push({ block, joined: impSummary, categoryId: targetCatId });
    }
  });

  const ordered = [];
  state.categories.forEach((cat) => {
    (blocksByCat.get(cat.id) || []).forEach((entry) => ordered.push(entry));
  });
  return ordered;
}

function syncAutoImpressionFromFindings(force = false) {
  if (!isStructuredExam()) return;
  const ordered = getOrderedStructuredFindingEntries();
  const bodyMaxWidth = getImpressionBodyMaxWidth();
  const activeSourceMap = new Map(ordered.map((e) => [e.block.id, e]));

  // 清除已不存在於報告中的 dismissed 紀錄
  for (const id of [...state.dismissedImpressionSourceIds]) {
    if (!activeSourceMap.has(id)) {
      state.dismissedImpressionSourceIds.delete(id);
    }
  }

  if (force) {
    state.dismissedImpressionSourceIds.clear();
    const customBlocks = state.impressionBlocks.filter((b) => !b.sourceBlockId && b.text.trim().length > 0);
    const rebuiltLinked = ordered.map(({ block, joined, categoryId }) => ({
      id: `imp_${block.id}`,
      sourceBlockId: block.id,
      categoryId,
      text: wrapBodyLines(joined, bodyMaxWidth),
      textEditedManually: false,
    }));
    state.impressionBlocks = [...rebuiltLinked, ...customBlocks];
  } else {
    // 1. 保留現有順序：移除已取消勾選/已刪除的連動區塊，並更新未手動編輯的連動文字
    const kept = [];
    const seenSources = new Set();
    state.impressionBlocks.forEach((impBlock) => {
      if (!impBlock.sourceBlockId) {
        kept.push(impBlock);
        return;
      }
      const entry = activeSourceMap.get(impBlock.sourceBlockId);
      if (!entry || state.dismissedImpressionSourceIds.has(impBlock.sourceBlockId)) {
        return;
      }
      seenSources.add(impBlock.sourceBlockId);
      impBlock.categoryId = entry.categoryId;
      if (!impBlock.textEditedManually) {
        impBlock.text = wrapBodyLines(entry.joined, bodyMaxWidth);
      }
      kept.push(impBlock);
    });

    // 2. 新勾選的異常自動附加進 Impression
    ordered.forEach(({ block, joined, categoryId }) => {
      if (seenSources.has(block.id) || state.dismissedImpressionSourceIds.has(block.id)) {
        return;
      }
      kept.push({
        id: `imp_${block.id}`,
        sourceBlockId: block.id,
        categoryId,
        text: wrapBodyLines(joined, bodyMaxWidth),
        textEditedManually: false,
      });
    });

    state.impressionBlocks = kept;
  }

  updateImpressionUI();
  if (state.isImpressionMode) {
    renderImpressionEditor();
  }
}

function highlightLinkedReportBlock(sourceBlockId, active) {
  if (!dom.reportEditor || !sourceBlockId) return;
  const blockEl = dom.reportEditor.querySelector(`.report-block[data-block-id="${CSS.escape(sourceBlockId)}"]`);
  if (blockEl) {
    blockEl.classList.toggle("is-linked-highlight", active);
    const groupEl = blockEl.closest(".structured-organ-group");
    if (groupEl) {
      groupEl.classList.toggle("is-linked-highlight", active);
    }
  }
}

function highlightLinkedImpressionBlock(reportBlockId, active) {
  if (!dom.impressionEditor || !reportBlockId) return;
  const impEl = dom.impressionEditor.querySelector(
    `.impression-block[data-source-block-id="${CSS.escape(reportBlockId)}"]`
  );
  if (impEl) {
    impEl.classList.toggle("is-linked-highlight", active);
  }
}

function clearAllLinkedHighlights() {
  if (dom.reportEditor) {
    dom.reportEditor
      .querySelectorAll(".is-linked-highlight")
      .forEach((el) => el.classList.remove("is-linked-highlight"));
  }
  if (dom.impressionEditor) {
    dom.impressionEditor
      .querySelectorAll(".is-linked-highlight")
      .forEach((el) => el.classList.remove("is-linked-highlight"));
  }
}

function getOrganShortBadgeText(categoryId) {
  if (!categoryId) return "";
  const idx = state.categories.findIndex((c) => c.id === categoryId);
  if (idx === -1) return "";
  const cat = state.categories[idx];
  const shortLabel = (cat.shortLabel && cat.shortLabel.trim()) || cat.title.split(" ")[0];
  return `${idx + 1}. ${shortLabel}`;
}

function pruneSelectedImpressionBlocks() {
  const validIds = new Set(state.impressionBlocks.map((b) => b.id));
  for (const id of [...state.selectedImpressionIds]) {
    if (!validIds.has(id)) {
      state.selectedImpressionIds.delete(id);
    }
  }
  if (state.lastSelectedImpressionId && !validIds.has(state.lastSelectedImpressionId)) {
    state.lastSelectedImpressionId = null;
  }
}

function updateImpressionSelectionUI() {
  pruneSelectedImpressionBlocks();
  if (dom.impressionEditor) {
    dom.impressionEditor.querySelectorAll(".impression-block").forEach((el) => {
      el.classList.toggle("is-selected", state.selectedImpressionIds.has(el.dataset.impBlockId));
    });
  }
  const count = state.selectedImpressionIds.size;
  if (dom.impSelectionBar && dom.impSelectionCount) {
    dom.impSelectionBar.hidden = count === 0;
    if (count > 0) {
      dom.impSelectionCount.textContent = `已選 ${count} 項`;
    }
  }
}

function clearImpressionSelection() {
  if (state.selectedImpressionIds.size === 0 && !state.lastSelectedImpressionId) return;
  state.selectedImpressionIds.clear();
  state.lastSelectedImpressionId = null;
  updateImpressionSelectionUI();
}

function selectImpressionBlockByClick(impBlockId, e) {
  const idx = state.impressionBlocks.findIndex((b) => b.id === impBlockId);
  if (idx === -1) return;

  if (e && e.shiftKey && state.lastSelectedImpressionId) {
    const anchorIdx = state.impressionBlocks.findIndex((b) => b.id === state.lastSelectedImpressionId);
    if (anchorIdx !== -1) {
      const start = Math.min(anchorIdx, idx);
      const end = Math.max(anchorIdx, idx);
      if (!(e.ctrlKey || e.metaKey)) {
        state.selectedImpressionIds.clear();
      }
      for (let i = start; i <= end; i += 1) {
        state.selectedImpressionIds.add(state.impressionBlocks[i].id);
      }
      updateImpressionSelectionUI();
      return;
    }
  }

  if (e && (e.ctrlKey || e.metaKey)) {
    if (state.selectedImpressionIds.has(impBlockId)) {
      state.selectedImpressionIds.delete(impBlockId);
    } else {
      state.selectedImpressionIds.add(impBlockId);
    }
    state.lastSelectedImpressionId = impBlockId;
    updateImpressionSelectionUI();
    return;
  }

  if (state.selectedImpressionIds.size === 1 && state.selectedImpressionIds.has(impBlockId)) {
    state.selectedImpressionIds.clear();
    state.lastSelectedImpressionId = null;
  } else {
    state.selectedImpressionIds.clear();
    state.selectedImpressionIds.add(impBlockId);
    state.lastSelectedImpressionId = impBlockId;
  }
  updateImpressionSelectionUI();
}

function moveSelectedImpressionBlocksByStep(delta, focusHandleId = null) {
  pruneSelectedImpressionBlocks();
  if (state.selectedImpressionIds.size === 0) return;

  const blocks = [...state.impressionBlocks];
  let changed = false;

  if (delta < 0) {
    if (!state.selectedImpressionIds.has(blocks[0].id)) {
      for (let i = 1; i < blocks.length; i += 1) {
        if (state.selectedImpressionIds.has(blocks[i].id) && !state.selectedImpressionIds.has(blocks[i - 1].id)) {
          [blocks[i - 1], blocks[i]] = [blocks[i], blocks[i - 1]];
          changed = true;
        }
      }
    }
  } else if (delta > 0) {
    if (!state.selectedImpressionIds.has(blocks[blocks.length - 1].id)) {
      for (let i = blocks.length - 2; i >= 0; i -= 1) {
        if (state.selectedImpressionIds.has(blocks[i].id) && !state.selectedImpressionIds.has(blocks[i + 1].id)) {
          [blocks[i + 1], blocks[i]] = [blocks[i], blocks[i + 1]];
          changed = true;
        }
      }
    }
  }

  if (!changed) return;

  state.impressionBlocks = blocks;
  renderImpressionEditor(focusHandleId ? { type: "handle", blockId: focusHandleId } : null);
  scheduleLiveReportSync(false);
}

function deleteSelectedImpressionBlocks() {
  pruneSelectedImpressionBlocks();
  const count = state.selectedImpressionIds.size;
  if (count === 0) return;

  const removed = state.impressionBlocks.filter((b) => state.selectedImpressionIds.has(b.id));
  removed.forEach((b) => {
    if (b.sourceBlockId) {
      state.dismissedImpressionSourceIds.add(b.sourceBlockId);
    }
  });
  state.impressionBlocks = state.impressionBlocks.filter((b) => !state.selectedImpressionIds.has(b.id));
  state.selectedImpressionIds.clear();
  state.lastSelectedImpressionId = null;
  clearAllLinkedHighlights();
  updateImpressionUI();
  renderImpressionEditor();
  scheduleLiveReportSync(false);
  showToast(`已從 Impression 移除 ${count} 項結論`);
}

function focusImpressionBlock(blockId, caret = null, type = "input") {
  if (!dom.impressionEditor || !blockId) return;
  if (type === "handle") {
    const handleEl = dom.impressionEditor.querySelector(
      `.impression-block[data-imp-block-id="${CSS.escape(blockId)}"] .report-block-handle`
    );
    if (handleEl) handleEl.focus({ preventScroll: true });
    return;
  }
  const ta = dom.impressionEditor.querySelector(
    `.impression-block[data-imp-block-id="${CSS.escape(blockId)}"] .report-block-input`
  );
  if (!ta) return;
  ta.focus({ preventScroll: true });
  const pos = typeof caret === "number" ? Math.min(caret, ta.value.length) : ta.value.length;
  ta.setSelectionRange(pos, pos);
}

function moveImpressionBlock(fromIdx, toIdx, focusCaret = null) {
  if (
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= state.impressionBlocks.length ||
    toIdx >= state.impressionBlocks.length ||
    fromIdx === toIdx
  ) {
    return;
  }
  const [moved] = state.impressionBlocks.splice(fromIdx, 1);
  state.impressionBlocks.splice(toIdx, 0, moved);
  renderImpressionEditor(
    focusCaret !== null ? { blockId: moved.id, caret: focusCaret } : null
  );
  scheduleLiveReportSync(false);
}

function removeImpressionBlock(impBlockId, focusPrev = false) {
  const idx = state.impressionBlocks.findIndex((b) => b.id === impBlockId);
  if (idx === -1) return;
  const [removed] = state.impressionBlocks.splice(idx, 1);
  if (removed && removed.sourceBlockId) {
    state.dismissedImpressionSourceIds.add(removed.sourceBlockId);
  }
  clearAllLinkedHighlights();
  updateImpressionUI();
  let focusTarget = null;
  if (focusPrev && state.impressionBlocks.length > 0) {
    const prevBlock = state.impressionBlocks[Math.max(0, idx - 1)];
    focusTarget = { blockId: prevBlock.id, caret: prevBlock.text.length };
  }
  renderImpressionEditor(focusTarget);
  scheduleLiveReportSync(false);
}

function reflowImpressionBlocks(width) {
  if (!width || width <= 0) return false;
  const bodyMaxWidth = getImpressionBodyMaxWidth(width);
  let changed = false;
  state.impressionBlocks.forEach((b) => {
    const nextText = reflowBlockBody(b.text, bodyMaxWidth);
    if (nextText !== b.text) {
      b.text = nextText;
      changed = true;
    }
  });
  return changed;
}

function clearImpressionDropIndicators() {
  if (!dom.impressionEditor) return;
  dom.impressionEditor
    .querySelectorAll(".impression-block.drop-before, .impression-block.drop-after")
    .forEach((el) => el.classList.remove("drop-before", "drop-after"));
}

function renderImpressionEditor(focusTarget = null) {
  if (!dom.impressionEditor) return;
  const prevScrollTop = dom.impressionEditor.scrollTop;
  const prevScrollLeft = dom.impressionEditor.scrollLeft;
  dom.impressionEditor.innerHTML = "";

  if (state.impressionBlocks.length === 0) {
    const emptyEl = document.createElement("div");
    emptyEl.className = "impression-empty-state";
    emptyEl.textContent = "目前尚未有異常發現。勾選左側異常片語時將自動連動帶入。";
    dom.impressionEditor.appendChild(emptyEl);
    updateImpressionSelectionUI();
    return;
  }

  if (state.includeImpressionHeading) {
    const headingEl = document.createElement("div");
    headingEl.className = "impression-heading-line";
    headingEl.textContent = "Impression:";
    dom.impressionEditor.appendChild(headingEl);
  }

  const listEl = document.createElement("div");
  listEl.className = "impression-blocks-list";
  const cfg = getStructuredConfig();
  const displayPrefix = (cfg.itemBullet || "  - ").trimStart();

  state.impressionBlocks.forEach((impBlock, idx) => {
    const blockEl = document.createElement("div");
    blockEl.className = `report-block impression-block${impBlock.sourceBlockId ? " is-linked" : ""}${
      state.selectedImpressionIds.has(impBlock.id) ? " is-selected" : ""
    }`;
    blockEl.dataset.impBlockId = impBlock.id;
    if (impBlock.sourceBlockId) {
      blockEl.dataset.sourceBlockId = impBlock.sourceBlockId;
    }
    blockEl.draggable = false;

    const rowEl = document.createElement("div");
    rowEl.className = "report-block-row";

    const handle = document.createElement("span");
    handle.className = "report-block-handle";
    handle.textContent = "⋮⋮";
    handle.tabIndex = 0;
    handle.title = "點選（Ctrl / Shift 可多選），拖曳或 Alt+↑↓ 移動，Delete 刪除";
    handle.setAttribute("role", "button");
    handle.setAttribute("aria-label", `選取、拖曳或移除 Impression 第 ${idx + 1} 項`);
    handle.addEventListener("mousedown", () => {
      blockEl.draggable = true;
    });
    handle.addEventListener("mouseup", () => {
      blockEl.draggable = false;
    });
    handle.addEventListener("click", (e) => {
      e.stopPropagation();
      handle.focus();
      selectImpressionBlockByClick(impBlock.id, e);
    });
    handle.addEventListener("keydown", (e) => {
      const curIdx = state.impressionBlocks.findIndex((b) => b.id === impBlock.id);
      if (curIdx === -1) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        if (state.selectedImpressionIds.size > 0 && state.selectedImpressionIds.has(impBlock.id)) {
          deleteSelectedImpressionBlocks();
        } else {
          removeImpressionBlock(impBlock.id, true);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        clearImpressionSelection();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        state.impressionBlocks.forEach((b) => state.selectedImpressionIds.add(b.id));
        state.lastSelectedImpressionId = impBlock.id;
        updateImpressionSelectionUI();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowUp") {
        e.preventDefault();
        if (!state.selectedImpressionIds.has(impBlock.id)) {
          state.selectedImpressionIds.clear();
          state.selectedImpressionIds.add(impBlock.id);
          state.lastSelectedImpressionId = impBlock.id;
        }
        moveSelectedImpressionBlocksByStep(-1, impBlock.id);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowDown") {
        e.preventDefault();
        if (!state.selectedImpressionIds.has(impBlock.id)) {
          state.selectedImpressionIds.clear();
          state.selectedImpressionIds.add(impBlock.id);
          state.lastSelectedImpressionId = impBlock.id;
        }
        moveSelectedImpressionBlocksByStep(1, impBlock.id);
        return;
      }
      if (e.key === "ArrowUp" && curIdx > 0) {
        e.preventDefault();
        const prev = state.impressionBlocks[curIdx - 1];
        if (e.shiftKey) {
          state.selectedImpressionIds.add(impBlock.id);
          state.selectedImpressionIds.add(prev.id);
          state.lastSelectedImpressionId = prev.id;
          updateImpressionSelectionUI();
        }
        focusImpressionBlock(prev.id, null, "handle");
        return;
      }
      if (e.key === "ArrowDown" && curIdx < state.impressionBlocks.length - 1) {
        e.preventDefault();
        const next = state.impressionBlocks[curIdx + 1];
        if (e.shiftKey) {
          state.selectedImpressionIds.add(impBlock.id);
          state.selectedImpressionIds.add(next.id);
          state.lastSelectedImpressionId = next.id;
          updateImpressionSelectionUI();
        }
        focusImpressionBlock(next.id, null, "handle");
      }
    });
    rowEl.appendChild(handle);

    const prefixEl = document.createElement("span");
    prefixEl.className = "report-block-prefix";
    prefixEl.textContent = displayPrefix;
    prefixEl.addEventListener("click", (e) => {
      e.stopPropagation();
      handle.focus();
      selectImpressionBlockByClick(impBlock.id, e);
    });
    rowEl.appendChild(prefixEl);

    const inputWrap = document.createElement("div");
    inputWrap.className = "report-block-input-wrap";

    const input = document.createElement("textarea");
    input.className = "report-block-input";
    input.rows = 1;
    input.spellcheck = false;
    input.value = impBlock.text;
    input.placeholder = "輸入 Impression 結論...";
    input.setAttribute("aria-label", `Impression 第 ${idx + 1} 項`);

    input.addEventListener("focus", () => {
      clearImpressionSelection();
    });

    input.addEventListener("input", () => {
      impBlock.text = input.value;
      impBlock.textEditedManually = true;
      autoResizeTextarea(input);
      updateImpressionUI();
      scheduleLiveReportSync(false);
    });

    if (impBlock.sourceBlockId) {
      blockEl.addEventListener("mouseenter", () => highlightLinkedReportBlock(impBlock.sourceBlockId, true));
      blockEl.addEventListener("mouseleave", () => highlightLinkedReportBlock(impBlock.sourceBlockId, false));
      input.addEventListener("focus", () => highlightLinkedReportBlock(impBlock.sourceBlockId, true));
      input.addEventListener("blur", () => highlightLinkedReportBlock(impBlock.sourceBlockId, false));
    }

    input.addEventListener("keydown", (e) => {
      const curIdx = state.impressionBlocks.findIndex((b) => b.id === impBlock.id);
      if (curIdx === -1) return;

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowUp") {
        e.preventDefault();
        if (curIdx > 0) moveImpressionBlock(curIdx, curIdx - 1, input.selectionStart);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowDown") {
        e.preventDefault();
        if (curIdx < state.impressionBlocks.length - 1) moveImpressionBlock(curIdx, curIdx + 1, input.selectionStart);
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const before = input.value.slice(0, input.selectionStart);
        const after = input.value.slice(input.selectionEnd);
        impBlock.text = before;
        impBlock.textEditedManually = true;
        const nextBlock = createEmptyImpressionBlock();
        nextBlock.text = after.replace(/^\n/, "");
        state.impressionBlocks.splice(curIdx + 1, 0, nextBlock);
        updateImpressionUI();
        renderImpressionEditor({ blockId: nextBlock.id, caret: 0 });
        scheduleLiveReportSync(false);
        return;
      }
      if (e.key === "Backspace" && input.selectionStart === 0 && input.selectionEnd === 0) {
        if (impBlock.text.length === 0) {
          e.preventDefault();
          removeImpressionBlock(impBlock.id, true);
          return;
        }
        if (curIdx > 0) {
          e.preventDefault();
          const prevBlock = state.impressionBlocks[curIdx - 1];
          const prevLen = prevBlock.text.length;
          const joiner = prevBlock.text && !prevBlock.text.endsWith(" ") && !impBlock.text.startsWith(" ") ? " " : "";
          prevBlock.text = `${prevBlock.text}${joiner}${impBlock.text}`;
          prevBlock.textEditedManually = true;
          const [removed] = state.impressionBlocks.splice(curIdx, 1);
          if (removed && removed.sourceBlockId) {
            state.dismissedImpressionSourceIds.add(removed.sourceBlockId);
          }
          updateImpressionUI();
          renderImpressionEditor({ blockId: prevBlock.id, caret: prevLen + joiner.length });
          scheduleLiveReportSync(false);
          return;
        }
      }
      if (e.key === "ArrowUp" && !e.shiftKey && !e.altKey) {
        const beforeCaret = input.value.slice(0, input.selectionStart);
        if (!beforeCaret.includes("\n") && curIdx > 0) {
          e.preventDefault();
          const prev = state.impressionBlocks[curIdx - 1];
          focusImpressionBlock(prev.id, prev.text.length);
        }
        return;
      }
      if (e.key === "ArrowDown" && !e.shiftKey && !e.altKey) {
        const afterCaret = input.value.slice(input.selectionEnd);
        if (!afterCaret.includes("\n") && curIdx < state.impressionBlocks.length - 1) {
          e.preventDefault();
          const next = state.impressionBlocks[curIdx + 1];
          focusImpressionBlock(next.id, 0);
        }
      }
    });

    inputWrap.appendChild(input);
    rowEl.appendChild(inputWrap);

    const metaEl = document.createElement("div");
    metaEl.className = "impression-block-meta";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "impression-block-del-btn";
    delBtn.textContent = "×";
    delBtn.title = "從 Impression 移除此項（不影響左側完整報告）";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      removeImpressionBlock(impBlock.id, false);
    });
    metaEl.appendChild(delBtn);

    rowEl.appendChild(metaEl);
    blockEl.appendChild(rowEl);

    // 拖曳排序（支援單選與多選群組拖曳）
    blockEl.addEventListener("dragstart", (e) => {
      if (!blockEl.draggable) {
        e.preventDefault();
        return;
      }
      if (state.selectedImpressionIds.has(impBlock.id) && state.selectedImpressionIds.size > 1) {
        state.draggingImpressionBlockIds = state.impressionBlocks
          .filter((b) => state.selectedImpressionIds.has(b.id))
          .map((b) => b.id);
      } else {
        clearImpressionSelection();
        state.draggingImpressionBlockIds = [impBlock.id];
      }
      state.draggingImpressionBlockIds.forEach((id) => {
        const el = dom.impressionEditor.querySelector(`.impression-block[data-imp-block-id="${CSS.escape(id)}"]`);
        if (el) el.classList.add("is-dragging");
      });
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", state.draggingImpressionBlockIds.join(","));
      }
    });

    blockEl.addEventListener("dragover", (e) => {
      if (state.draggingImpressionBlockIds.length === 0 || state.draggingImpressionBlockIds.includes(impBlock.id)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      clearImpressionDropIndicators();
      const rect = blockEl.getBoundingClientRect();
      const isAfter = e.clientY > rect.top + rect.height / 2;
      blockEl.classList.add(isAfter ? "drop-after" : "drop-before");
    });

    blockEl.addEventListener("dragleave", (e) => {
      if (!blockEl.contains(e.relatedTarget)) {
        blockEl.classList.remove("drop-before", "drop-after");
      }
    });

    blockEl.addEventListener("drop", (e) => {
      e.preventDefault();
      const draggedIds =
        state.draggingImpressionBlockIds.length > 0
          ? [...state.draggingImpressionBlockIds]
          : (e.dataTransfer ? e.dataTransfer.getData("text/plain").split(",").filter(Boolean) : []);
      if (draggedIds.length === 0 || draggedIds.includes(impBlock.id)) {
        clearImpressionDropIndicators();
        return;
      }

      const draggedSet = new Set(draggedIds);
      const movedBlocks = state.impressionBlocks.filter((b) => draggedSet.has(b.id));
      const remaining = state.impressionBlocks.filter((b) => !draggedSet.has(b.id));
      const targetIdx = remaining.findIndex((b) => b.id === impBlock.id);
      if (movedBlocks.length > 0 && targetIdx !== -1) {
        const rect = blockEl.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        const insertAt = isAfter ? targetIdx + 1 : targetIdx;
        const nextBlocks = [...remaining];
        nextBlocks.splice(insertAt, 0, ...movedBlocks);
        state.impressionBlocks = nextBlocks;
        renderImpressionEditor();
        scheduleLiveReportSync(false);
      }

      state.draggingImpressionBlockIds = [];
      clearImpressionDropIndicators();
    });

    blockEl.addEventListener("dragend", () => {
      state.draggingImpressionBlockIds = [];
      blockEl.draggable = false;
      if (dom.impressionEditor) {
        dom.impressionEditor.querySelectorAll(".impression-block.is-dragging").forEach((el) => {
          el.classList.remove("is-dragging");
        });
      }
      clearImpressionDropIndicators();
    });

    listEl.appendChild(blockEl);
  });

  dom.impressionEditor.appendChild(listEl);
  dom.impressionEditor.querySelectorAll(".report-block-input").forEach((ta) => autoResizeTextarea(ta));
  dom.impressionEditor.scrollTop = prevScrollTop;
  dom.impressionEditor.scrollLeft = prevScrollLeft;
  updateImpressionSelectionUI();

  if (focusTarget && focusTarget.blockId) {
    requestAnimationFrame(() =>
      focusImpressionBlock(focusTarget.blockId, focusTarget.caret, focusTarget.type || "input")
    );
  }
}

function importAbnormalFindingsToImpression() {
  if (!isStructuredExam()) return;
  const ordered = getOrderedStructuredFindingEntries();
  if (ordered.length === 0) {
    showToast("目前沒有已勾選的異常發現可同步");
    return;
  }
  syncAutoImpressionFromFindings(true);
  scheduleLiveReportSync(false);
  showToast(`已同步 ${ordered.length} 項異常發現至 Impression`);
}

function applyLineWrapGuideUI(width) {
  if (dom.reportEditor) {
    if (width > 0) {
      dom.reportEditor.classList.add("has-wrap-guide");
      dom.reportEditor.style.setProperty("--wrap-guide-ch", `${width}ch`);
    } else {
      dom.reportEditor.classList.remove("has-wrap-guide");
    }
  }
  if (dom.impressionEditor) {
    if (width > 0) {
      dom.impressionEditor.classList.add("has-wrap-guide");
      dom.impressionEditor.style.setProperty("--wrap-guide-ch", `${width}ch`);
    } else {
      dom.impressionEditor.classList.remove("has-wrap-guide");
    }
  }
  if (dom.wrapReportBtn) {
    dom.wrapReportBtn.title =
      width > 0
        ? `依每行最多 ${width} 字元重新斷行並對齊縮排`
        : "目前未限制行寬（請先在設定中指定每行最大字元）";
  }
}

function loadLineWrapWidthPreference() {
  let width = DEFAULT_LINE_WRAP_WIDTH;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_LINE_WRAP_WIDTH);
    if (saved !== null) {
      width = clampLineWrapWidth(saved);
    }
  } catch (err) {
    console.warn("讀取每行最大字元設定失敗:", err);
  }
  if (dom.lineWrapWidthInput) {
    dom.lineWrapWidthInput.value = String(width);
  }
  applyLineWrapGuideUI(width);
}

function saveLineWrapWidthPreference(width) {
  try {
    localStorage.setItem(STORAGE_KEY_LINE_WRAP_WIDTH, String(width));
    notifyLocalDataChanged();
  } catch (err) {
    console.warn("儲存每行最大字元設定失敗:", err);
  }
}

function loadUsePhraseTitlePreference() {
  if (!dom.usePhraseTitleToggle) return;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_USE_PHRASE_TITLE);
    dom.usePhraseTitleToggle.checked = saved === null ? true : saved === "true";
  } catch (err) {
    console.warn("讀取片語標題顯示設定失敗:", err);
    dom.usePhraseTitleToggle.checked = true;
  }
}

function saveUsePhraseTitlePreference(enabled) {
  try {
    localStorage.setItem(STORAGE_KEY_USE_PHRASE_TITLE, String(Boolean(enabled)));
    notifyLocalDataChanged();
  } catch (err) {
    console.warn("儲存片語標題顯示設定失敗:", err);
  }
}

function clampSplitRatio(ratio) {
  const num = Number(ratio);
  if (!Number.isFinite(num)) return DEFAULT_SPLIT_RATIO;
  return Math.max(25, Math.min(75, num));
}

function resizeAllReportTextareas() {
  if (dom.reportEditor) {
    dom.reportEditor
      .querySelectorAll(".report-header-input, .report-block-input")
      .forEach((ta) => autoResizeTextarea(ta));
  }
  if (dom.impressionEditor) {
    dom.impressionEditor
      .querySelectorAll(".report-block-input")
      .forEach((ta) => autoResizeTextarea(ta));
  }
}

function setSplitRatio(ratio, persist = true) {
  if (!dom.workspace) return;
  const clamped = clampSplitRatio(ratio);
  const propName = state.isImpressionMode ? "--impression-left-ratio" : "--left-pane-ratio";
  dom.workspace.style.setProperty(propName, `${clamped.toFixed(2)}%`);
  if (dom.workspaceResizer) {
    dom.workspaceResizer.setAttribute("aria-valuenow", String(Math.round(clamped)));
  }
  resizeAllReportTextareas();
  if (persist && !state.isImpressionMode) {
    try {
      localStorage.setItem(STORAGE_KEY_SPLIT_RATIO, clamped.toFixed(2));
      notifyLocalDataChanged();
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
    const propName = state.isImpressionMode ? "--impression-left-ratio" : "--left-pane-ratio";
    const fallbackRatio = state.isImpressionMode ? 51 : DEFAULT_SPLIT_RATIO;
    const current = parseFloat(dom.workspace.style.getPropertyValue(propName));
    setSplitRatio(Number.isFinite(current) ? current : fallbackRatio, true);
  };

  dom.workspaceResizer.addEventListener("pointerup", finishDrag);
  dom.workspaceResizer.addEventListener("pointercancel", finishDrag);

  dom.workspaceResizer.addEventListener("dblclick", () => {
    setSplitRatio(state.isImpressionMode ? 51 : DEFAULT_SPLIT_RATIO, true);
    showToast("已重設左右欄位寬度");
  });

  dom.workspaceResizer.addEventListener("keydown", (e) => {
    const propName = state.isImpressionMode ? "--impression-left-ratio" : "--left-pane-ratio";
    const fallbackRatio = state.isImpressionMode ? 51 : DEFAULT_SPLIT_RATIO;
    const current = parseFloat(dom.workspace.style.getPropertyValue(propName)) || fallbackRatio;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplitRatio(current - 2, true);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplitRatio(current + 2, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      setSplitRatio(fallbackRatio, true);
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
    notifyLocalDataChanged();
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
  notifyLocalDataChanged();
  if (theme === "dark") {
    dom.themeIcon.textContent = "☀️";
    dom.themeLabel.textContent = "淺色模式";
  } else {
    dom.themeIcon.textContent = "🌙";
    dom.themeLabel.textContent = "閱片室深色";
  }
}

function cloneCategories(categories) {
  return (categories || []).map((cat) => ({
    id: cat.id,
    title: cat.title,
    shortLabel: typeof cat.shortLabel === "string" ? cat.shortLabel : "",
    phrases: Array.isArray(cat.phrases)
      ? cat.phrases.map((p) => ({
          id: p.id,
          title: typeof p.title === "string" ? p.title : "",
          en: p.en,
          impression: typeof p.impression === "string" ? p.impression.trim() : "",
          type: p.type,
          defaultChecked: Boolean(p.defaultChecked),
        }))
      : [],
  }));
}

function cloneStructuredConfig(cfg) {
  const src = cfg && typeof cfg === "object" ? cfg : {};
  return {
    showDividerBanner:
      typeof src.showDividerBanner === "boolean"
        ? src.showDividerBanner
        : DEFAULT_STRUCTURED_CONFIG.showDividerBanner,
    dividerText:
      typeof src.dividerText === "string" && src.dividerText.trim()
        ? src.dividerText.trim()
        : DEFAULT_STRUCTURED_CONFIG.dividerText,
    dividerLength:
      Number.isFinite(Number(src.dividerLength)) && Number(src.dividerLength) >= 20
        ? Math.min(120, Math.round(Number(src.dividerLength)))
        : DEFAULT_STRUCTURED_CONFIG.dividerLength,
    findingsHeading:
      typeof src.findingsHeading === "string" && src.findingsHeading.trim()
        ? src.findingsHeading.trim()
        : DEFAULT_STRUCTURED_CONFIG.findingsHeading,
    defaultNormalText:
      typeof src.defaultNormalText === "string" && src.defaultNormalText.trim()
        ? src.defaultNormalText.trim()
        : DEFAULT_STRUCTURED_CONFIG.defaultNormalText,
    comparisonDefault:
      typeof src.comparisonDefault === "string" && src.comparisonDefault.trim()
        ? src.comparisonDefault.trim()
        : DEFAULT_STRUCTURED_CONFIG.comparisonDefault,
    itemBullet:
      typeof src.itemBullet === "string" && src.itemBullet.length > 0
        ? src.itemBullet
        : DEFAULT_STRUCTURED_CONFIG.itemBullet,
  };
}

function isStructuredExam(exam = getActiveExam()) {
  return Boolean(exam && exam.layoutMode === "structured");
}

function getStructuredConfig(exam = getActiveExam()) {
  return cloneStructuredConfig(exam ? exam.structuredConfig : null);
}

function getOrganNumberPrefix(index) {
  const num = index + 1;
  return num < 10 ? `${num}. ` : `${num}.`;
}

function computeStructuredColonCol(categories) {
  let maxLen = 0;
  (categories || []).forEach((cat, idx) => {
    const raw = `${getOrganNumberPrefix(idx)}${cat.title || ""}`;
    maxLen = Math.max(maxLen, getDisplayWidth(raw));
  });
  return maxLen;
}

function formatOrganHeaderLine(index, title, colonCol) {
  const raw = `${getOrganNumberPrefix(index)}${title || ""}`;
  const pad = Math.max(0, colonCol - getDisplayWidth(raw));
  return `${raw}${" ".repeat(pad)}:`;
}

function getTechniqueForViewIndex(exam, idx) {
  if (!exam || !Array.isArray(exam.techniques) || exam.techniques.length === 0) return "";
  if (typeof idx === "number" && idx >= 0 && idx < exam.techniques.length) {
    return String(exam.techniques[idx] || "");
  }
  return String(exam.techniques[0] || "");
}

function cloneExam(exam) {
  const modality = String(exam.modality || "OTHER").toUpperCase();
  const layoutMode = exam.layoutMode === "structured" ? "structured" : "bullet";
  const views = Array.isArray(exam.views)
    ? exam.views.map((v) => String(v || "").trim()).filter(Boolean)
    : [];
  const techniques = Array.isArray(exam.techniques)
    ? exam.techniques.map((t) => String(t || "").replace(/\r\n/g, "\n").trim())
    : [];
  const name = String(exam.name || "Custom Exam").trim() || "Custom Exam";
  return {
    id: String(exam.id || `exam_${Date.now()}`),
    name,
    fullName: typeof exam.fullName === "string" ? exam.fullName.trim() : "",
    modality,
    layoutMode,
    viewLabel:
      typeof exam.viewLabel === "string" && exam.viewLabel.trim()
        ? exam.viewLabel.trim()
        : modality === "XR"
          ? "Projection / View"
          : "Protocol / Technique",
    views: views.length > 0 ? views : [`${name}:`],
    techniques,
    structuredConfig: cloneStructuredConfig(exam.structuredConfig),
    comparisonPrefix:
      typeof exam.comparisonPrefix === "string" && exam.comparisonPrefix.trim()
        ? exam.comparisonPrefix.trim()
        : `Compared with previous ${name}:`,
    isBuiltIn: Boolean(exam.isBuiltIn),
    categories: cloneCategories(exam.categories),
  };
}

function cloneExams(exams) {
  return (exams || []).map(cloneExam);
}

function cloneDefaultExams() {
  const source = typeof DEFAULT_EXAMS !== "undefined" && Array.isArray(DEFAULT_EXAMS) ? DEFAULT_EXAMS : [];
  return cloneExams(source);
}

function getDefaultExamById(examId) {
  const source = typeof DEFAULT_EXAMS !== "undefined" && Array.isArray(DEFAULT_EXAMS) ? DEFAULT_EXAMS : [];
  return source.find((e) => e.id === examId) || null;
}

function getDefaultPhraseMap(examId = "cxr") {
  const map = new Map();
  const targetExam = getDefaultExamById(examId);
  const cats = targetExam ? targetExam.categories : DEFAULT_CATEGORIES;
  (cats || []).forEach((cat) => {
    (cat.phrases || []).forEach((p) => {
      map.set(p.id, p);
    });
  });
  return map;
}

function getActiveExam() {
  if (!Array.isArray(state.exams) || state.exams.length === 0) {
    state.exams = cloneDefaultExams();
  }
  let found = state.exams.find((e) => e.id === state.activeExamId);
  if (!found) {
    found = state.exams[0];
    state.activeExamId = found ? found.id : "cxr";
  }
  return found;
}

function loadExams() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXAMS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        state.exams = cloneExams(parsed);
        return;
      }
    }
  } catch (err) {
    console.warn("讀取檢查模板庫失敗，使用預設檢查:", err);
  }

  // 初次升級：載入所有內建檢查，並自動遷移舊版 CXR 自訂片語
  state.exams = cloneDefaultExams();
  try {
    const legacyRaw = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const defaultMap = getDefaultPhraseMap("cxr");
        const migratedCats = parsed.map((cat) => ({
          id: cat.id,
          title: cat.title,
          shortLabel: typeof cat.shortLabel === "string" ? cat.shortLabel : CATEGORY_SHORT_LABELS[cat.id] || "",
          phrases: Array.isArray(cat.phrases)
            ? cat.phrases.map((p) => {
                if (typeof p.title === "string") {
                  return p;
                }
                const def = defaultMap.get(p.id);
                const fallbackTitle = def && def.en === p.en && typeof def.title === "string" ? def.title : "";
                return {
                  ...p,
                  title: fallbackTitle,
                };
              })
            : [],
        }));
        const cxrExam = state.exams.find((e) => e.id === "cxr");
        if (cxrExam) {
          cxrExam.categories = cloneCategories(migratedCats);
        }
      }
    }
  } catch (err) {
    console.warn("遷移舊版 CXR 片語庫失敗:", err);
  }
}

function saveExams() {
  try {
    localStorage.setItem(STORAGE_KEY_EXAMS, JSON.stringify(state.exams));
    const cxrExam = state.exams.find((e) => e.id === "cxr");
    if (cxrExam) {
      localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(cxrExam.categories));
    }
    notifyLocalDataChanged();
  } catch (err) {
    console.warn("儲存檢查模板庫失敗:", err);
  }
}

function loadActiveExamId() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_ACTIVE_EXAM);
    if (saved && state.exams.some((e) => e.id === saved)) {
      state.activeExamId = saved;
      return;
    }
  } catch (err) {
    console.warn("讀取目前檢查項目失敗:", err);
  }
  state.activeExamId = state.exams[0] ? state.exams[0].id : "cxr";
}

function saveActiveExamId() {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE_EXAM, state.activeExamId);
  } catch (err) {
    console.warn("儲存目前檢查項目失敗:", err);
  }
}

function saveCategories() {
  const activeExam = getActiveExam();
  if (activeExam) {
    activeExam.categories = state.categories;
  }
  saveExams();
}

function updateConfigSummary() {
  if (!dom.configSummaryText) return;
  const viewText = (dom.viewSelect && dom.viewSelect.value ? dom.viewSelect.value.trim() : "").replace(/:$/, "");
  const parts = [];
  if (viewText) parts.push(viewText);
  if (dom.includeComparisonCheck && dom.includeComparisonCheck.checked) {
    const compVal = dom.comparisonInput ? dom.comparisonInput.value.trim() : "";
    parts.push(`Comp: ${compVal || (isStructuredExam() ? getStructuredConfig().comparisonDefault : "On")}`);
  }
  dom.configSummaryText.textContent = parts.join("  ·  ") || "Projection / Comparison 設定";
}

function setConfigCollapsed(collapsed) {
  const next = Boolean(collapsed);
  state.isConfigCollapsed = next;
  if (dom.configCard) {
    dom.configCard.classList.toggle("is-collapsed", next);
  }
  if (dom.configCollapseToggleBtn) {
    dom.configCollapseToggleBtn.setAttribute("aria-expanded", String(!next));
  }
  if (dom.configCollapseLabel) {
    dom.configCollapseLabel.textContent = next ? "展開" : "收合";
  }
  if (!next && dom.techniqueInput && !dom.techniqueFieldGroup.hidden) {
    requestAnimationFrame(() => autoResizeTextarea(dom.techniqueInput));
  }
}

function syncActiveExamUI() {
  const exam = getActiveExam();
  if (!exam) return;

  const structured = isStructuredExam(exam);
  const cfg = getStructuredConfig(exam);
  state.categories = exam.categories;

  if (dom.appSubtitle) {
    dom.appSubtitle.textContent = exam.fullName
      ? `${exam.name} · ${exam.fullName} — Structured Reporting Builder`
      : `${exam.name} — Structured Reporting Builder`;
  }

  if (dom.viewSelectLabel) {
    dom.viewSelectLabel.textContent =
      exam.viewLabel || (exam.modality === "XR" ? "Projection / View" : "Protocol / Technique");
  }

  if (dom.viewSelect) {
    const views = Array.isArray(exam.views) && exam.views.length > 0 ? exam.views : [`${exam.name}:`];
    dom.viewSelect.innerHTML = "";
    views.forEach((v, idx) => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      if (idx === 0) opt.selected = true;
      dom.viewSelect.appendChild(opt);
    });
    state.lastViewValue = dom.viewSelect.value;
  }

  if (dom.techniqueFieldGroup && dom.techniqueInput) {
    dom.techniqueFieldGroup.hidden = !structured;
    if (structured) {
      dom.techniqueInput.value = getTechniqueForViewIndex(exam, dom.viewSelect ? dom.viewSelect.selectedIndex : 0);
      autoResizeTextarea(dom.techniqueInput);
    }
  }

  if (dom.compNoneChipBtn) {
    if (structured) {
      dom.compNoneChipBtn.textContent = cfg.comparisonDefault;
      dom.compNoneChipBtn.setAttribute("data-comp", cfg.comparisonDefault);
    } else {
      dom.compNoneChipBtn.textContent = "None";
      dom.compNoneChipBtn.setAttribute("data-comp", "None available");
    }
  }

  if (dom.includeComparisonCheck && dom.comparisonInput) {
    if (structured) {
      dom.includeComparisonCheck.checked = true;
      dom.comparisonInput.disabled = false;
      if (dom.refreshPacsDatesBtn) dom.refreshPacsDatesBtn.hidden = false;
      if (!dom.comparisonInput.value.trim() || dom.comparisonInput.value.trim() === "None available") {
        dom.comparisonInput.value = cfg.comparisonDefault;
      }
    } else if (dom.comparisonInput.value.trim() === cfg.comparisonDefault && !state.selectedPacsLabel) {
      dom.comparisonInput.value = "";
      dom.includeComparisonCheck.checked = false;
      dom.comparisonInput.disabled = true;
      if (dom.refreshPacsDatesBtn) dom.refreshPacsDatesBtn.hidden = true;
    }
  }

  if (dom.presetNormalBtn) {
    dom.presetNormalBtn.textContent = structured ? "✓ 全部正常" : "✓ 正常範本";
    dom.presetNormalBtn.title = structured
      ? `將所有器官重設為 ${cfg.defaultNormalText}`
      : "套用目前檢查的預設正常範本";
  }

  if (dom.resetPhrasesBtn) {
    const hasDefault = Boolean(getDefaultExamById(exam.id));
    dom.resetPhrasesBtn.hidden = !hasDefault;
    dom.resetPhrasesBtn.textContent = `↺ 還原 ${exam.name} 預設片語`;
  }

  updateConfigSummary();
  updateImpressionUI();
  updateDocumentTitle();
}

function renderExamTabs() {
  if (!dom.examTabsContainer) return;
  dom.examTabsContainer.innerHTML = "";

  state.exams.forEach((exam) => {
    const isActive = exam.id === state.activeExamId;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `exam-tab${isActive ? " is-active" : ""}`;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(isActive));
    btn.title = exam.fullName ? `${exam.name} (${exam.fullName})` : exam.name;

    const modKey = String(exam.modality || "OTHER").toLowerCase();
    const badge = document.createElement("span");
    badge.className = `exam-modality-badge mod-${["xr", "ct", "mri", "us"].includes(modKey) ? modKey : "other"}`;
    badge.textContent = exam.modality || "OTHER";
    btn.appendChild(badge);

    const label = document.createElement("span");
    label.textContent = exam.name;
    btn.appendChild(label);

    btn.addEventListener("click", () => {
      if (exam.id !== state.activeExamId) {
        switchExam(exam.id);
      }
    });

    dom.examTabsContainer.appendChild(btn);
  });
}

function switchExam(examId) {
  const target = state.exams.find((e) => e.id === examId);
  if (!target) return;

  closeContextMenu();
  closeFieldPopover();
  closeReportAutocomplete();

  state.activeExamId = target.id;
  saveActiveExamId();

  // 切換檢查時重設暫時性編輯與篩選狀態
  state.searchQuery = "";
  if (dom.phraseSearchInput) dom.phraseSearchInput.value = "";
  state.activeFilter = "all";
  state.collapsedCategories.clear();
  state.kbActiveIndex = -1;
  state.editingPhraseId = null;
  state.addingCategoryId = null;
  state.selectedBlockIds.clear();
  state.lastSelectedBlockId = null;
  state.undoStack = [];
  state.isManuallyEdited = false;
  state.impressionBlocks = [];
  state.dismissedImpressionSourceIds.clear();
  if (!isStructuredExam(target)) {
    setImpressionMode(false);
  } else if (state.isImpressionMode) {
    renderImpressionEditor();
  }
  if (dom.manualEditBanner) dom.manualEditBanner.hidden = true;

  syncActiveExamUI();
  renderExamTabs();
  applyNormalPreset(false);
  renderCategories();
  updateReportOutput(false);
  showToast(`已切換至 ${target.name}${target.fullName ? ` (${target.fullName})` : ""}`);
}

function renderExamCategoriesEditor() {
  if (!dom.examCategoriesEditorList) return;
  dom.examCategoriesEditorList.innerHTML = "";

  if (state.examModalDraftCategories.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.style.padding = "0.75rem";
    empty.textContent = "尚未建立分類，請點擊右上角「+ 新增分類」。";
    dom.examCategoriesEditorList.appendChild(empty);
    return;
  }

  state.examModalDraftCategories.forEach((cat, idx) => {
    const row = document.createElement("div");
    row.className = "exam-cat-row";

    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.className = "exam-cat-title-input";
    titleInput.placeholder = "分類完整標題（如 Discs & Canal）";
    titleInput.value = cat.title || "";
    titleInput.addEventListener("input", () => {
      cat.title = titleInput.value;
      renderExamDefaultPhrasesEditor();
    });

    const shortInput = document.createElement("input");
    shortInput.type = "text";
    shortInput.className = "exam-cat-short-input";
    shortInput.placeholder = "簡短標籤";
    shortInput.value = cat.shortLabel || "";
    shortInput.addEventListener("input", () => {
      cat.shortLabel = shortInput.value;
    });

    const countSpan = document.createElement("span");
    countSpan.className = "exam-cat-phrase-count";
    countSpan.textContent = `${(cat.phrases || []).length} 句`;

    const actions = document.createElement("div");
    actions.className = "exam-cat-row-actions";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "exam-cat-icon-btn";
    upBtn.textContent = "↑";
    upBtn.title = "上移分類";
    upBtn.disabled = idx === 0;
    upBtn.addEventListener("click", () => {
      if (idx > 0) {
        const tmp = state.examModalDraftCategories[idx - 1];
        state.examModalDraftCategories[idx - 1] = state.examModalDraftCategories[idx];
        state.examModalDraftCategories[idx] = tmp;
        renderExamCategoriesEditor();
        renderExamDefaultPhrasesEditor();
      }
    });

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "exam-cat-icon-btn";
    downBtn.textContent = "↓";
    downBtn.title = "下移分類";
    downBtn.disabled = idx === state.examModalDraftCategories.length - 1;
    downBtn.addEventListener("click", () => {
      if (idx < state.examModalDraftCategories.length - 1) {
        const tmp = state.examModalDraftCategories[idx + 1];
        state.examModalDraftCategories[idx + 1] = state.examModalDraftCategories[idx];
        state.examModalDraftCategories[idx] = tmp;
        renderExamCategoriesEditor();
        renderExamDefaultPhrasesEditor();
      }
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "exam-cat-icon-btn danger";
    delBtn.textContent = "×";
    delBtn.title = "刪除此分類";
    delBtn.addEventListener("click", () => {
      if ((cat.phrases || []).length > 0) {
        if (!window.confirm(`分類「${cat.title || "未命名"}」內含 ${cat.phrases.length} 句片語，確定要移除嗎？`)) {
          return;
        }
      }
      state.examModalDraftCategories.splice(idx, 1);
      renderExamCategoriesEditor();
      renderExamDefaultPhrasesEditor();
    });

    actions.append(upBtn, downBtn, delBtn);
    row.append(titleInput, shortInput, countSpan, actions);
    dom.examCategoriesEditorList.appendChild(row);
  });
}

function renderExamDefaultPhrasesEditor() {
  if (!dom.examDefaultPhrasesField || !dom.examDefaultPhrasesList) return;
  dom.examDefaultPhrasesList.innerHTML = "";

  const categoriesWithPhrases = state.examModalDraftCategories.filter(
    (cat) => Array.isArray(cat.phrases) && cat.phrases.length > 0
  );

  if (categoriesWithPhrases.length === 0) {
    dom.examDefaultPhrasesField.hidden = true;
    return;
  }

  dom.examDefaultPhrasesField.hidden = false;
  if (dom.examSyncCurrentCheckedBtn) {
    dom.examSyncCurrentCheckedBtn.hidden = state.examModalMode !== "edit";
  }

  categoriesWithPhrases.forEach((cat) => {
    const group = document.createElement("div");
    group.className = "exam-defaults-group";

    const groupTitle = document.createElement("div");
    groupTitle.className = "exam-defaults-group-title";
    groupTitle.textContent = cat.title.trim() || "未命名分類";
    group.appendChild(groupTitle);

    cat.phrases.forEach((phrase, pIdx) => {
      const label = document.createElement("label");
      label.className = `exam-default-item${phrase.defaultChecked ? " is-checked" : ""}`;
      label.title = phrase.en;

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = Boolean(phrase.defaultChecked);
      cb.addEventListener("change", () => {
        phrase.defaultChecked = cb.checked;
        label.classList.toggle("is-checked", cb.checked);
      });

      const textSpan = document.createElement("span");
      textSpan.className = "exam-default-item-text";
      textSpan.textContent = phrase.title ? `${phrase.title} — ${phrase.en}` : phrase.en;

      const typePill = document.createElement("span");
      const pType = phrase.type === "normal" || phrase.type === "device" ? phrase.type : "abnormal";
      typePill.className = `exam-default-type-pill type-${pType}`;
      typePill.textContent = pType === "normal" ? "Normal" : pType === "device" ? "Device" : "Abnormal";

      const reorderBtns = document.createElement("span");
      reorderBtns.className = "exam-default-reorder";

      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "exam-cat-icon-btn";
      upBtn.textContent = "↑";
      upBtn.title = "上移片語";
      upBtn.disabled = pIdx === 0;
      upBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pIdx > 0) {
          const tmp = cat.phrases[pIdx - 1];
          cat.phrases[pIdx - 1] = cat.phrases[pIdx];
          cat.phrases[pIdx] = tmp;
          renderExamDefaultPhrasesEditor();
        }
      });

      const downBtn = document.createElement("button");
      downBtn.type = "button";
      downBtn.className = "exam-cat-icon-btn";
      downBtn.textContent = "↓";
      downBtn.title = "下移片語";
      downBtn.disabled = pIdx === cat.phrases.length - 1;
      downBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pIdx < cat.phrases.length - 1) {
          const tmp = cat.phrases[pIdx + 1];
          cat.phrases[pIdx + 1] = cat.phrases[pIdx];
          cat.phrases[pIdx] = tmp;
          renderExamDefaultPhrasesEditor();
        }
      });

      reorderBtns.append(upBtn, downBtn);
      label.append(cb, textSpan, typePill, reorderBtns);
      group.appendChild(label);
    });

    dom.examDefaultPhrasesList.appendChild(group);
  });
}

function openExamModal(mode = "add") {
  if (!dom.examModal) return;
  closeSettingsPanel();
  closeContextMenu();
  closeFieldPopover();

  state.examModalMode = mode === "edit" ? "edit" : "add";
  const activeExam = getActiveExam();

  if (state.examModalMode === "edit" && activeExam) {
    const cfg = getStructuredConfig(activeExam);
    dom.examModalTitle.textContent = `編輯檢查模板：${activeExam.name}`;
    dom.examModalSubtitle.textContent = "修改檢查名稱、Modality、投照 / Protocol 選項與系統分類。";
    dom.examCloneSourceRow.hidden = true;
    dom.examNameInput.value = activeExam.name || "";
    dom.examModalitySelect.value = activeExam.modality || "OTHER";
    dom.examFullNameInput.value = activeExam.fullName || "";
    dom.examComparisonPrefixInput.value = activeExam.comparisonPrefix || "";
    if (dom.examLayoutModeRow) {
      dom.examLayoutModeRow.hidden = true;
    }
    if (dom.examLayoutModeSelect) {
      dom.examLayoutModeSelect.value = activeExam.layoutMode === "structured" ? "structured" : "bullet";
    }
    if (dom.examStructuredOptionsBox) {
      dom.examStructuredOptionsBox.hidden = activeExam.layoutMode !== "structured";
    }
    if (dom.examDefaultNormalInput) {
      dom.examDefaultNormalInput.value = cfg.defaultNormalText;
    }
    if (dom.examShowDividerCheck) {
      dom.examShowDividerCheck.checked = cfg.showDividerBanner;
    }
    if (dom.examTechniquesTextarea) {
      dom.examTechniquesTextarea.value = (activeExam.techniques || []).join("\n---\n");
    }
    dom.examViewsTextarea.value = (activeExam.views || []).join("\n");
    state.examModalDraftCategories = cloneCategories(activeExam.categories);
    dom.duplicateExamBtn.hidden = false;
    dom.deleteExamBtn.hidden = state.exams.length <= 1;
    dom.saveExamModalBtn.textContent = "儲存變更";
  } else {
    dom.examModalTitle.textContent = "新增檢查模板";
    dom.examModalSubtitle.textContent = "建立專屬檢查（如 L-Spine MRI、Knee XR、Neck CT 等），或複製現有模板快速修改。";
    dom.examCloneSourceRow.hidden = false;

    // 填入起始範本下拉選單
    dom.examCloneSourceSelect.innerHTML = '<option value="">從空白檢查開始</option>';
    state.exams.forEach((ex) => {
      const opt = document.createElement("option");
      opt.value = ex.id;
      opt.textContent = `複製：${ex.name} (${ex.modality})`;
      dom.examCloneSourceSelect.appendChild(opt);
    });
    dom.examCloneSourceSelect.value = "";

    dom.examNameInput.value = "";
    dom.examModalitySelect.value = "CT";
    dom.examFullNameInput.value = "";
    dom.examComparisonPrefixInput.value = "";
    if (dom.examLayoutModeRow) {
      dom.examLayoutModeRow.hidden = false;
    }
    if (dom.examLayoutModeSelect) {
      dom.examLayoutModeSelect.value = "structured";
    }
    if (dom.examStructuredOptionsBox) {
      dom.examStructuredOptionsBox.hidden = false;
    }
    if (dom.examDefaultNormalInput) {
      dom.examDefaultNormalInput.value = DEFAULT_STRUCTURED_CONFIG.defaultNormalText;
    }
    if (dom.examShowDividerCheck) {
      dom.examShowDividerCheck.checked = true;
    }
    if (dom.examTechniquesTextarea) {
      dom.examTechniquesTextarea.value = "";
    }
    dom.examViewsTextarea.value = "";
    state.examModalDraftCategories = [
      { id: `cat_${Date.now()}_1`, title: "Findings", shortLabel: "Findings", phrases: [] },
      { id: `cat_${Date.now()}_2`, title: "Impression / Others", shortLabel: "Others", phrases: [] },
    ];
    dom.duplicateExamBtn.hidden = true;
    dom.deleteExamBtn.hidden = true;
    dom.saveExamModalBtn.textContent = "建立檢查";
  }

  renderExamCategoriesEditor();
  renderExamDefaultPhrasesEditor();
  dom.examModal.hidden = false;
  requestAnimationFrame(() => {
    dom.examNameInput.focus();
  });
}

function closeExamModal() {
  if (!dom.examModal) return;
  dom.examModal.hidden = true;
}

function applyCloneSourceInExamModal(sourceExamId) {
  if (!sourceExamId) {
    state.examModalDraftCategories = [
      { id: `cat_${Date.now()}_1`, title: "Findings", shortLabel: "Findings", phrases: [] },
    ];
    renderExamCategoriesEditor();
    renderExamDefaultPhrasesEditor();
    return;
  }
  const src = state.exams.find((e) => e.id === sourceExamId);
  if (!src) return;

  const ts = Date.now();
  if (!dom.examNameInput.value.trim()) {
    dom.examNameInput.value = `${src.name} (Copy)`;
  }
  dom.examModalitySelect.value = src.modality || "OTHER";
  dom.examFullNameInput.value = src.fullName || "";
  dom.examComparisonPrefixInput.value = src.comparisonPrefix || "";
  if (dom.examLayoutModeSelect) {
    dom.examLayoutModeSelect.value = src.layoutMode === "structured" ? "structured" : "bullet";
  }
  if (dom.examStructuredOptionsBox) {
    dom.examStructuredOptionsBox.hidden = src.layoutMode !== "structured";
  }
  const srcCfg = getStructuredConfig(src);
  if (dom.examDefaultNormalInput) {
    dom.examDefaultNormalInput.value = srcCfg.defaultNormalText;
  }
  if (dom.examShowDividerCheck) {
    dom.examShowDividerCheck.checked = srcCfg.showDividerBanner;
  }
  if (dom.examTechniquesTextarea) {
    dom.examTechniquesTextarea.value = (src.techniques || []).join("\n---\n");
  }
  dom.examViewsTextarea.value = (src.views || []).join("\n");
  state.examModalDraftCategories = cloneCategories(src.categories).map((cat, cIdx) => ({
    ...cat,
    id: `cat_${ts}_${cIdx}`,
    phrases: cat.phrases.map((p, pIdx) => ({
      ...p,
      id: `phr_${ts}_${cIdx}_${pIdx}`,
    })),
  }));
  renderExamCategoriesEditor();
  renderExamDefaultPhrasesEditor();
}

function saveExamModal() {
  const name = dom.examNameInput.value.trim();
  if (!name) {
    showToast("請輸入檢查簡稱");
    dom.examNameInput.focus();
    return;
  }

  const modality = dom.examModalitySelect.value || "OTHER";
  const layoutMode = dom.examLayoutModeSelect && dom.examLayoutModeSelect.value === "structured" ? "structured" : "bullet";
  const fullName = dom.examFullNameInput.value.trim();
  const comparisonPrefix = dom.examComparisonPrefixInput.value.trim() || `Comparison with previous ${name}:`;
  const views = dom.examViewsTextarea.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const finalViews = views.length > 0 ? views : [`${name}:`];
  const rawTechs = dom.examTechniquesTextarea ? dom.examTechniquesTextarea.value.trim() : "";
  const techniques = rawTechs
    ? rawTechs
        .split(/\r?\n---\r?\n/)
        .map((chunk) => chunk.trim())
        .filter(Boolean)
    : [];
  const structuredConfig = cloneStructuredConfig({
    defaultNormalText: dom.examDefaultNormalInput ? dom.examDefaultNormalInput.value.trim() : "",
    showDividerBanner: dom.examShowDividerCheck ? dom.examShowDividerCheck.checked : true,
  });

  const cleanedCategories = state.examModalDraftCategories
    .map((cat, idx) => ({
      id: cat.id || `cat_${Date.now()}_${idx}`,
      title: String(cat.title || "").trim(),
      shortLabel: String(cat.shortLabel || "").trim(),
      phrases: Array.isArray(cat.phrases) ? cat.phrases : [],
    }))
    .filter((cat) => cat.title.length > 0);

  if (cleanedCategories.length === 0) {
    showToast("請至少保留一個具有標題的分類");
    return;
  }

  if (state.examModalMode === "edit") {
    const activeExam = getActiveExam();
    if (!activeExam) return;
    activeExam.name = name;
    activeExam.modality = modality;
    activeExam.layoutMode = layoutMode;
    activeExam.fullName = fullName;
    activeExam.viewLabel = modality === "XR" ? "Projection / View" : "Protocol / Study";
    activeExam.views = finalViews;
    activeExam.techniques = techniques;
    activeExam.structuredConfig = structuredConfig;
    activeExam.comparisonPrefix = comparisonPrefix;
    activeExam.categories = cloneCategories(cleanedCategories);

    state.categories = activeExam.categories;
    const validIds = new Set();
    state.categories.forEach((c) => c.phrases.forEach((p) => validIds.add(p.id)));
    state.selectedOrder = state.selectedOrder.filter((id) => validIds.has(id));
    state.checkedIds = new Set(state.selectedOrder);
    if (state.activeFilter !== "all" && state.activeFilter !== "selected") {
      if (!state.categories.some((c) => c.id === state.activeFilter)) {
        state.activeFilter = "all";
      }
    }

    saveExams();
    syncActiveExamUI();
    renderExamTabs();
    renderCategories();
    updateReportOutput();
    closeExamModal();
    showToast(`✓ 已儲存「${name}」檢查設定`);
  } else {
    const newId = `exam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newExam = cloneExam({
      id: newId,
      name,
      fullName,
      modality,
      layoutMode,
      viewLabel: modality === "XR" ? "Projection / View" : "Protocol / Study",
      views: finalViews,
      techniques,
      structuredConfig,
      comparisonPrefix,
      isBuiltIn: false,
      categories: cleanedCategories,
    });

    state.exams.push(newExam);
    saveExams();
    closeExamModal();
    switchExam(newExam.id);
    showToast(`✓ 已新增檢查「${name}」，可開始在各分類新增片語！`);
  }
}

function duplicateCurrentExam() {
  const activeExam = getActiveExam();
  if (!activeExam) return;
  const ts = Date.now();
  const copyName = `${activeExam.name} Copy`;
  const duplicated = cloneExam({
    ...activeExam,
    id: `exam_${ts}_${Math.random().toString(36).slice(2, 6)}`,
    name: copyName,
    isBuiltIn: false,
    categories: activeExam.categories.map((cat, cIdx) => ({
      ...cat,
      id: `cat_${ts}_${cIdx}`,
      phrases: cat.phrases.map((p, pIdx) => ({
        ...p,
        id: `phr_${ts}_${cIdx}_${pIdx}`,
      })),
    })),
  });
  state.exams.push(duplicated);
  saveExams();
  closeExamModal();
  switchExam(duplicated.id);
  showToast(`⧉ 已複製為「${copyName}」`);
}

function deleteCurrentExam() {
  if (state.exams.length <= 1) {
    showToast("至少需保留一個檢查模板");
    return;
  }
  const activeExam = getActiveExam();
  if (!activeExam) return;
  const phraseTotal = activeExam.categories.reduce((acc, c) => acc + c.phrases.length, 0);
  if (!window.confirm(`確定要刪除檢查「${activeExam.name}」嗎？（內含 ${phraseTotal} 句片語，此操作無法復原）`)) {
    return;
  }
  const idx = state.exams.findIndex((e) => e.id === activeExam.id);
  state.exams.splice(idx, 1);
  saveExams();
  closeExamModal();
  const nextExam = state.exams[Math.max(0, idx - 1)] || state.exams[0];
  switchExam(nextExam.id);
  showToast(`已刪除檢查「${activeExam.name}」`);
}

function quickAddCategory() {
  const title = window.prompt("請輸入新分類名稱（例如：Discs & Canal、Soft Tissues）：");
  if (!title || !title.trim()) return;
  const trimmed = title.trim();
  const activeExam = getActiveExam();
  if (!activeExam) return;

  pushUndoSnapshot(`新增分類「${trimmed}」`);
  const newCat = {
    id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    title: trimmed,
    shortLabel: trimmed.split(/[\s&/]+/)[0].slice(0, 12),
    phrases: [],
  };
  state.categories.push(newCat);
  state.activeFilter = "all";
  state.addingCategoryId = newCat.id;
  saveCategories();
  renderCategories();
  showToast(`✓ 已新增分類「${trimmed}」，可直接新增片語`);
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

function cloneReportBlocks(blocks) {
  return (blocks || []).map((b) => ({
    id: b.id,
    phraseId: b.phraseId || null,
    categoryId: b.categoryId || null,
    text: String(b.text || ""),
    textEditedManually: Boolean(b.textEditedManually),
    templateSegments: Array.isArray(b.templateSegments) ? b.templateSegments.map((s) => ({ ...s })) : null,
    fields: Array.isArray(b.fields)
      ? b.fields.map((f) => ({
          id: f.id,
          kind: f.kind || "picklist",
          placeholder: f.placeholder || "",
          options: [...(f.options || [])],
          multi: Boolean(f.multi),
          selectedIndices: Array.isArray(f.selectedIndices) ? [...f.selectedIndices] : [f.selectedIndex || 0],
          selectedIndex: f.selectedIndex || 0,
          value: f.value,
        }))
      : [],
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
    reportHeaderText: state.reportHeaderText,
    reportBlocks: cloneReportBlocks(state.reportBlocks),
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

  if (snapshot.isManuallyEdited) {
    state.reportHeaderText = snapshot.reportHeaderText || "";
    state.reportBlocks = cloneReportBlocks(snapshot.reportBlocks);
    state.isManuallyEdited = true;
    dom.manualEditBanner.hidden = false;
    renderReportEditor();
  } else {
    updateReportOutput();
  }

  showToast(snapshot.label ? `↺ 已復原：${snapshot.label}` : "↺ 已復原上一步操作");
}

function resetCategoriesToDefault() {
  const activeExam = getActiveExam();
  if (!activeExam) return;
  const defaultExam = getDefaultExamById(activeExam.id);
  if (!defaultExam) {
    showToast("自訂檢查沒有系統預設值，可點「✎ 編輯」管理分類與片語");
    return;
  }
  if (!window.confirm(`確定要將「${activeExam.name}」的分類與片語還原為系統預設值嗎？（新增或修改的片語將會重設）`)) {
    return;
  }
  pushUndoSnapshot(`還原 ${activeExam.name} 預設片語庫`);
  const fresh = cloneExam(defaultExam);
  activeExam.categories = fresh.categories;
  activeExam.views = fresh.views;
  activeExam.techniques = fresh.techniques;
  activeExam.layoutMode = fresh.layoutMode;
  activeExam.structuredConfig = fresh.structuredConfig;
  activeExam.viewLabel = fresh.viewLabel;
  activeExam.comparisonPrefix = fresh.comparisonPrefix;
  state.categories = activeExam.categories;
  saveExams();
  state.editingPhraseId = null;
  state.addingCategoryId = null;
  syncActiveExamUI();
  applyNormalPreset(false);
  renderCategories();
  updateReportOutput();
  closeSettingsPanel();
  showToast(`已還原 ${activeExam.name} 預設片語庫`);
}

function openContextMenu(e, categoryId, phraseId, itemEl) {
  e.preventDefault();
  closeContextMenu();

  state.contextTarget = { categoryId, phraseId, element: itemEl };
  itemEl.classList.add("is-context-target");

  const cat = state.categories.find((c) => c.id === categoryId);
  const idx = cat ? cat.phrases.findIndex((p) => p.id === phraseId) : -1;
  if (dom.ctxMoveUpBtn) {
    dom.ctxMoveUpBtn.disabled = idx <= 0;
  }
  if (dom.ctxMoveDownBtn) {
    dom.ctxMoveDownBtn.disabled = !cat || idx < 0 || idx >= cat.phrases.length - 1;
  }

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
  const activeExam = getActiveExam();
  const structured = isStructuredExam(activeExam);

  if (!structured) {
    state.categories.forEach((cat) => {
      cat.phrases.forEach((p) => {
        if (p.defaultChecked) {
          addCheckedId(p.id);
        }
      });
    });
  } else {
    state.impressionBlocks = [];
    state.dismissedImpressionSourceIds.clear();
    updateImpressionUI();
    if (state.isImpressionMode) {
      renderImpressionEditor();
    }
    const cfg = getStructuredConfig(activeExam);
    if (dom.includeComparisonCheck && dom.comparisonInput && !dom.comparisonInput.value.trim()) {
      dom.includeComparisonCheck.checked = true;
      dom.comparisonInput.disabled = false;
      dom.comparisonInput.value = cfg.comparisonDefault;
    }
  }

  if (shouldRender) {
    renderCategories();
    updateReportOutput(false);
    showToast(
      structured
        ? `已重設「${activeExam ? activeExam.name : ""}」所有器官為 ${getStructuredConfig(activeExam).defaultNormalText}`
        : `已套用「${activeExam ? activeExam.name : ""}」預設正常範本`
    );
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
function addPhrase(
  categoryId,
  rawText,
  type = "abnormal",
  autoCheck = true,
  rawTitle = "",
  defaultChecked = false,
  rawImpression = ""
) {
  const en = normalizePhraseText(rawText);
  if (!en) {
    showToast("片語內容不可為空");
    return false;
  }

  const targetCat = state.categories.find((c) => c.id === categoryId);
  if (!targetCat) return false;

  pushUndoSnapshot("新增片語");
  const cleanImp = String(rawImpression || "").trim();
  const newPhrase = {
    id: `phrase_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: String(rawTitle || "").trim(),
    en,
    impression: cleanImp ? normalizePhraseText(cleanImp) : "",
    type,
    defaultChecked: Boolean(defaultChecked),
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
function updatePhrase(
  categoryId,
  phraseId,
  rawText,
  newType,
  rawTitle = "",
  defaultChecked = null,
  rawImpression = null
) {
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
  phrase.title = String(rawTitle || "").trim();
  phrase.en = en;
  phrase.type = newType;
  if (typeof defaultChecked === "boolean") {
    phrase.defaultChecked = defaultChecked;
  }
  if (rawImpression !== null) {
    const cleanImp = String(rawImpression || "").trim();
    phrase.impression = cleanImp ? normalizePhraseText(cleanImp) : "";
  }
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

function clearPhraseDropIndicators() {
  if (!dom.categoriesContainer) return;
  dom.categoriesContainer
    .querySelectorAll(".is-drop-before, .is-drop-after, .is-drop-target")
    .forEach((el) => el.classList.remove("is-drop-before", "is-drop-after", "is-drop-target"));
}

// 調整片語排列順序（支援同分類或跨分類拖曳）
function movePhraseOrder(fromCategoryId, phraseId, toCategoryId, targetIndex) {
  const srcCat = state.categories.find((c) => c.id === fromCategoryId);
  const dstCat = state.categories.find((c) => c.id === toCategoryId);
  if (!srcCat || !dstCat) return;

  const fromIdx = srcCat.phrases.findIndex((p) => p.id === phraseId);
  if (fromIdx === -1) return;

  let insertIdx = typeof targetIndex === "number" ? targetIndex : dstCat.phrases.length;
  if (srcCat === dstCat) {
    if (insertIdx === fromIdx || insertIdx === fromIdx + 1) return;
    if (insertIdx > fromIdx) insertIdx -= 1;
  }
  insertIdx = Math.max(0, Math.min(dstCat.phrases.length, insertIdx));

  pushUndoSnapshot("調整片語順序");
  const [moved] = srcCat.phrases.splice(fromIdx, 1);
  dstCat.phrases.splice(insertIdx, 0, moved);
  saveCategories();
  renderCategories();
}

function movePhraseByStep(categoryId, phraseId, delta) {
  const cat = state.categories.find((c) => c.id === categoryId);
  if (!cat) return;
  const idx = cat.phrases.findIndex((p) => p.id === phraseId);
  if (idx === -1) return;
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= cat.phrases.length) return;

  pushUndoSnapshot("調整片語順序");
  const [moved] = cat.phrases.splice(idx, 1);
  cat.phrases.splice(nextIdx, 0, moved);
  saveCategories();
  renderCategories();
}

function handlePhraseToggle(categoryId, phrase, isChecked, recordUndo = true) {
  if (recordUndo) {
    pushUndoSnapshot(isChecked ? "勾選片語" : "取消勾選片語");
    if (!state.isConfigCollapsed) {
      setConfigCollapsed(true);
    }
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

function createInlineEditorRow({
  initialTitle = "",
  initialText = "",
  initialImpression = "",
  showImpressionField = false,
  initialType = "abnormal",
  initialDefaultChecked = false,
  titlePlaceholder = "顯示標題（選填，留空則顯示完整句子）",
  placeholder = "輸入英文報告完整句子...",
  onSave,
  onCancel,
}) {
  const row = document.createElement("div");
  row.className = "phrase-edit-row";

  const topLine = document.createElement("div");
  topLine.className = "phrase-edit-line";

  const titleInput = document.createElement("input");
  titleInput.type = "text";
  titleInput.className = "phrase-edit-input phrase-edit-title-input";
  titleInput.value = initialTitle;
  titleInput.placeholder = titlePlaceholder;
  titleInput.setAttribute("aria-label", "片語顯示標題");

  const select = document.createElement("select");
  select.className = "phrase-edit-select";
  select.setAttribute("aria-label", "片語類型");
  select.innerHTML = `
    <option value="abnormal" ${initialType === "abnormal" ? "selected" : ""}>Abnormal</option>
    <option value="normal" ${initialType === "normal" ? "selected" : ""}>Normal</option>
    <option value="device" ${initialType === "device" ? "selected" : ""}>Device</option>
  `;

  const defaultCheckLabel = document.createElement("label");
  defaultCheckLabel.className = "phrase-edit-default-check";
  defaultCheckLabel.title = "勾選後，切換至此檢查或按「✓ 正常範本」時會預設選取此片語";
  const defaultCheckInput = document.createElement("input");
  defaultCheckInput.type = "checkbox";
  defaultCheckInput.checked = Boolean(initialDefaultChecked);
  const defaultCheckText = document.createElement("span");
  defaultCheckText.textContent = "預設勾選";
  defaultCheckLabel.append(defaultCheckInput, defaultCheckText);

  topLine.appendChild(titleInput);
  topLine.appendChild(select);
  topLine.appendChild(defaultCheckLabel);

  const bottomLine = document.createElement("div");
  bottomLine.className = "phrase-edit-line";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "phrase-edit-input";
  input.value = initialText;
  input.placeholder = placeholder;
  input.setAttribute("aria-label", "英文報告完整句子");

  let impressionLine = null;
  let impressionInput = null;
  if (showImpressionField) {
    impressionLine = document.createElement("div");
    impressionLine.className = "phrase-edit-line phrase-edit-impression-line";

    const impLabel = document.createElement("span");
    impLabel.className = "phrase-edit-imp-tag";
    impLabel.textContent = "Impression";

    impressionInput = document.createElement("input");
    impressionInput.type = "text";
    impressionInput.className = "phrase-edit-input phrase-edit-impression-input";
    impressionInput.value = initialImpression;
    impressionInput.placeholder = "Impression 精簡結論（選填，留空則自動帶入完整描述）";
    impressionInput.setAttribute("aria-label", "Impression 精簡結論");

    impressionLine.appendChild(impLabel);
    impressionLine.appendChild(impressionInput);
  }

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
    onSave(
      input.value,
      select.value,
      titleInput.value,
      defaultCheckInput.checked,
      impressionInput ? impressionInput.value : ""
    );
  };

  saveBtn.addEventListener("click", submitEdit);
  cancelBtn.addEventListener("click", onCancel);

  titleInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!input.value.trim()) {
        input.focus();
      } else {
        submitEdit();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  });

  if (impressionInput) {
    impressionInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitEdit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    });
  }

  btns.appendChild(saveBtn);
  btns.appendChild(cancelBtn);

  bottomLine.appendChild(input);
  bottomLine.appendChild(btns);

  const tokenBar = document.createElement("div");
  tokenBar.className = "phrase-edit-tokens";
  const tokenLabel = document.createElement("span");
  tokenLabel.className = "phrase-edit-tokens-label";
  tokenLabel.textContent = "插入變數：";
  tokenBar.appendChild(tokenLabel);

  const quickTokens = [
    ...state.picklistGroups.map((g) => ({
      token: `{${g.name}}`,
      label: g.multi ? `{${g.name}}*` : `{${g.name}}`,
      title: `插入 {${g.name}}${g.multi ? "（可複選）" : "（單選）"}：${g.options.join(" | ")}`,
    })),
    { token: "{選項1|選項2}", label: "{A|B}", title: "插入自訂單選變數（加 + 號如 {+A|B} 可複選）" },
    { token: "___", label: "___ 填空", title: "插入自由輸入填空欄位（報告中按 Tab 或點擊即可直接輸入）" },
  ];

  quickTokens.forEach(({ token, label, title }) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "phrase-token-chip";
    chip.textContent = label;
    chip.title = title;
    chip.addEventListener("mousedown", (e) => {
      e.preventDefault();
    });
    chip.addEventListener("click", () => {
      const targetInput = impressionInput && document.activeElement === impressionInput ? impressionInput : input;
      const start = typeof targetInput.selectionStart === "number" ? targetInput.selectionStart : targetInput.value.length;
      const end = typeof targetInput.selectionEnd === "number" ? targetInput.selectionEnd : targetInput.value.length;
      const before = targetInput.value.slice(0, start);
      const after = targetInput.value.slice(end);
      const needLeadingSpace = before.length > 0 && !/\s$/.test(before) ? " " : "";
      const insertStr = `${needLeadingSpace}${token}`;
      targetInput.value = `${before}${insertStr}${after}`;
      const nextPos = before.length + insertStr.length;
      targetInput.focus();
      targetInput.setSelectionRange(nextPos, nextPos);
    });
    tokenBar.appendChild(chip);
  });

  const manageGroupsBtn = document.createElement("button");
  manageGroupsBtn.type = "button";
  manageGroupsBtn.className = "phrase-token-chip phrase-token-chip-manage";
  manageGroupsBtn.textContent = "⚙ 編輯群組";
  manageGroupsBtn.title = "編輯快捷變數群組與單/複選設定";
  manageGroupsBtn.addEventListener("click", () => {
    openPicklistModal();
  });
  tokenBar.appendChild(manageGroupsBtn);

  row.appendChild(topLine);
  row.appendChild(bottomLine);
  if (impressionLine) {
    row.appendChild(impressionLine);
  }
  row.appendChild(tokenBar);

  // 自動聚焦輸入框
  requestAnimationFrame(() => {
    titleInput.focus();
    titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);
  });

  return row;
}

function getSearchTokens(query) {
  const parts = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return [...new Set(parts)];
}

function matchesSearchTokens(phrase, catTitle, tokens) {
  if (tokens.length === 0) return true;
  const hayEn = getPhraseSearchableText(phrase).toLowerCase();
  const hayTitle = String(phrase.title || "").toLowerCase();
  const hayCat = String(catTitle || "").toLowerCase();
  return tokens.every((tok) => hayTitle.includes(tok) || hayEn.includes(tok) || hayCat.includes(tok));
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
  const structured = isStructuredExam();

  const makePill = ({ id, label, count = 0, showCount = false, title = "", organStatus = null }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = state.activeFilter === id;
    btn.className = [
      "filter-pill",
      isActive ? "is-active" : "",
      isSearching && isActive && id !== "all" ? "is-search-bypass" : "",
      organStatus === "normal" ? "is-organ-normal" : "",
      organStatus === "abnormal" ? "is-organ-abnormal" : "",
    ]
      .filter(Boolean)
      .join(" ");
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(isActive));
    if (title) btn.title = title;

    if (organStatus) {
      const dot = document.createElement("span");
      dot.className = "organ-pill-dot";
      dot.setAttribute("aria-hidden", "true");
      btn.appendChild(dot);
    }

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

  dom.categoryFilterBar.appendChild(makePill({ id: "all", label: structured ? "全部器官" : "全部" }));
  dom.categoryFilterBar.appendChild(
    makePill({
      id: "selected",
      label: structured ? "有異常" : "已勾選",
      count: totalSelected,
      showCount: true,
      title: structured ? "僅顯示目前已勾選異常的器官與片語" : "僅顯示目前已勾選的片語",
    })
  );

  state.categories.forEach((cat, idx) => {
    const checkedCount = cat.phrases.filter((p) => state.checkedIds.has(p.id)).length;
    const customCount = structured
      ? state.reportBlocks.filter((b) => b.categoryId === cat.id && !b.phraseId && b.text.trim().length > 0).length
      : 0;
    const organTotal = checkedCount + customCount;
    const shortLabel = (cat.shortLabel && cat.shortLabel.trim()) || CATEGORY_SHORT_LABELS[cat.id] || cat.title.split(" ")[0];
    dom.categoryFilterBar.appendChild(
      makePill({
        id: cat.id,
        label: structured ? `${idx + 1}. ${shortLabel}` : shortLabel,
        count: organTotal,
        title: structured ? `僅顯示 ${idx + 1}. ${cat.title}` : `僅顯示 ${cat.title}`,
        organStatus: structured ? (organTotal > 0 ? "abnormal" : "normal") : null,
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
  const structured = isStructuredExam();
  const structuredCfg = structured ? getStructuredConfig() : null;

  state.categories.forEach((cat, catIdx) => {
    if (!isSearching && state.activeFilter !== "all" && state.activeFilter !== "selected" && state.activeFilter !== cat.id) {
      return;
    }

    const filteredPhrases = cat.phrases.filter((p) => {
      if (isSearching) {
        return matchesSearchTokens(p, cat.title, tokens);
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
    card.className = `category-card${isCollapsed ? " is-collapsed" : ""}${structured && checkedInCat > 0 ? " is-organ-abnormal" : ""}`;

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
    if (structured) {
      const idxBadge = document.createElement("span");
      idxBadge.className = "organ-index-badge";
      idxBadge.textContent = String(catIdx + 1);
      titleBtn.appendChild(idxBadge);
    }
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
      countBadge.className = `category-count${structured ? " is-organ-abnormal-reset" : ""}`;
      countBadge.textContent = structured ? `${checkedInCat} 異常 ×` : `${checkedInCat} selected ×`;
      countBadge.title = structured
        ? `點擊重設 ${cat.title} 為 ${structuredCfg.defaultNormalText}`
        : `點擊取消 ${cat.title} 的所有已勾選片語`;
      countBadge.addEventListener("click", (e) => {
        e.stopPropagation();
        clearCategorySelections(cat.id);
      });
      headerActions.appendChild(countBadge);
    } else if (structured) {
      const normalPill = document.createElement("span");
      normalPill.className = "organ-status-normal-pill";
      normalPill.textContent = cat.normalText || structuredCfg.defaultNormalText;
      headerActions.appendChild(normalPill);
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
      const canReorderPhrases = !isSearching && state.activeFilter !== "selected";

      if (canReorderPhrases) {
        list.addEventListener("dragover", (e) => {
          if (!state.draggingPhrase) return;
          e.preventDefault();
          if (e.target === list) {
            clearPhraseDropIndicators();
            list.classList.add("is-drop-target");
          }
        });
        list.addEventListener("dragleave", (e) => {
          if (e.target === list) {
            list.classList.remove("is-drop-target");
          }
        });
        list.addEventListener("drop", (e) => {
          if (!state.draggingPhrase) return;
          if (e.target !== list) return;
          e.preventDefault();
          const { categoryId: fromCatId, phraseId } = state.draggingPhrase;
          state.draggingPhrase = null;
          clearPhraseDropIndicators();
          movePhraseOrder(fromCatId, phraseId, cat.id, cat.phrases.length);
        });
      }

      // 若正在此分類內新增片語，顯示行內新增表單
      if (state.addingCategoryId === cat.id) {
        const addRow = createInlineEditorRow({
          initialTitle: "",
          initialText: "",
          initialImpression: "",
          showImpressionField: structured,
          initialType: cat.id === "lines" ? "device" : "abnormal",
          initialDefaultChecked: false,
          placeholder: `Add phrase to ${cat.title}...`,
          onSave: (val, type, title, defaultChecked, impression) => {
            addPhrase(cat.id, val, type, true, title, defaultChecked, impression);
          },
          onCancel: () => {
            state.addingCategoryId = null;
            renderCategories();
          },
        });
        list.appendChild(addRow);
      }

      const usePhraseTitle = dom.usePhraseTitleToggle ? dom.usePhraseTitleToggle.checked : true;

      filteredPhrases.forEach((phrase) => {
        // 若該片語正在編輯中，顯示行內編輯器
        if (state.editingPhraseId === phrase.id) {
          const editRow = createInlineEditorRow({
            initialTitle: phrase.title || "",
            initialText: phrase.en,
            initialImpression: phrase.impression || "",
            showImpressionField: structured,
            initialType: phrase.type,
            initialDefaultChecked: Boolean(phrase.defaultChecked),
            onSave: (val, type, title, defaultChecked, impression) => {
              updatePhrase(cat.id, phrase.id, val, type, title, defaultChecked, impression);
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

        if (canReorderPhrases) {
          label.draggable = true;
          const dragHandle = document.createElement("span");
          dragHandle.className = "phrase-drag-handle";
          dragHandle.textContent = "⋮⋮";
          dragHandle.title = "拖曳調整片語順序（支援跨分類拖曳）";
          dragHandle.setAttribute("aria-hidden", "true");
          dragHandle.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
          });
          label.appendChild(dragHandle);

          label.addEventListener("dragstart", (e) => {
            state.draggingPhrase = { categoryId: cat.id, phraseId: phrase.id };
            label.classList.add("is-dragging-phrase");
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", phrase.id);
            }
          });

          label.addEventListener("dragover", (e) => {
            if (!state.draggingPhrase || state.draggingPhrase.phraseId === phrase.id) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = label.getBoundingClientRect();
            const isBefore = e.clientY < rect.top + rect.height / 2;
            clearPhraseDropIndicators();
            label.classList.add(isBefore ? "is-drop-before" : "is-drop-after");
          });

          label.addEventListener("drop", (e) => {
            if (!state.draggingPhrase || state.draggingPhrase.phraseId === phrase.id) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = label.getBoundingClientRect();
            const isBefore = e.clientY < rect.top + rect.height / 2;
            const { categoryId: fromCatId, phraseId: draggedId } = state.draggingPhrase;
            state.draggingPhrase = null;
            clearPhraseDropIndicators();
            const targetIdx = cat.phrases.findIndex((p) => p.id === phrase.id);
            if (targetIdx !== -1) {
              movePhraseOrder(fromCatId, draggedId, cat.id, isBefore ? targetIdx : targetIdx + 1);
            }
          });

          label.addEventListener("dragend", () => {
            state.draggingPhrase = null;
            label.classList.remove("is-dragging-phrase");
            clearPhraseDropIndicators();
          });
        }

        const typeDot = document.createElement("span");
        typeDot.className = `phrase-type-dot is-${phrase.type || "abnormal"}`;
        typeDot.setAttribute("aria-hidden", "true");

        const content = document.createElement("div");
        content.className = "phrase-content";

        const customTitle = String(phrase.title || "").trim();
        if (usePhraseTitle && customTitle) {
          label.title = phrase.en;
          const titleEl = document.createElement("div");
          titleEl.className = "phrase-title";
          appendHighlightedText(titleEl, customTitle, tokens);
          content.appendChild(titleEl);

          if (isSearching) {
            const subEl = document.createElement("div");
            subEl.className = "phrase-en-sub";
            appendHighlightedText(subEl, phrase.en, tokens);
            content.appendChild(subEl);
          }
        } else {
          const enEl = document.createElement("div");
          enEl.className = "phrase-en";
          appendHighlightedText(enEl, phrase.en, tokens);
          content.appendChild(enEl);
        }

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

function getCharDisplayWidth(ch) {
  const code = ch.codePointAt(0);
  if (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  ) {
    return 2;
  }
  return 1;
}

function getDisplayWidth(str) {
  let width = 0;
  for (const ch of str) {
    width += getCharDisplayWidth(ch);
  }
  return width;
}

function wrapTextWithPrefix(prefix, text, maxWidth) {
  const cleanPrefix = String(prefix || "");
  const cleanText = String(text || "");
  if (!maxWidth || maxWidth <= 0) {
    return `${cleanPrefix}${cleanText}`;
  }

  const prefixWidth = getDisplayWidth(cleanPrefix);
  const indent = " ".repeat(prefixWidth);
  const rawSegments = cleanText.replace(/\r\n/g, "\n").split("\n");
  const outLines = [];

  rawSegments.forEach((segment, segIdx) => {
    const linePrefix = segIdx === 0 ? cleanPrefix : indent;
    const words = segment.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      outLines.push(linePrefix.trimEnd());
      return;
    }

    let currentLine = linePrefix;
    let currentWidth = prefixWidth;
    let hasWordOnLine = false;

    words.forEach((word) => {
      const wordWidth = getDisplayWidth(word);
      const sepWidth = hasWordOnLine ? 1 : 0;
      if (hasWordOnLine && currentWidth + sepWidth + wordWidth > maxWidth) {
        outLines.push(currentLine);
        currentLine = `${indent}${word}`;
        currentWidth = prefixWidth + wordWidth;
        hasWordOnLine = true;
      } else {
        currentLine += (hasWordOnLine ? " " : "") + word;
        currentWidth += sepWidth + wordWidth;
        hasWordOnLine = true;
      }
    });

    outLines.push(currentLine);
  });

  return outLines.join("\n");
}

function reflowReportText(rawText, maxWidth) {
  if (!maxWidth || maxWidth <= 0) return rawText;
  const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  const bulletRegex = /^(\s*(?:[-•*]\s+|\d+\.\s+))(.*)$/;

  lines.forEach((line) => {
    if (line.trim() === "") {
      blocks.push({ isBlank: true });
      return;
    }

    const bulletMatch = line.match(bulletRegex);
    if (bulletMatch) {
      const prefix = bulletMatch[1];
      const text = bulletMatch[2].trim();
      blocks.push({
        isBlank: false,
        isBullet: true,
        prefix,
        indentWidth: getDisplayWidth(prefix),
        text,
      });
      return;
    }

    const leadingSpacesMatch = line.match(/^(\s*)(.*)$/);
    const leadingSpaces = leadingSpacesMatch ? leadingSpacesMatch[1] : "";
    const content = leadingSpacesMatch ? leadingSpacesMatch[2].trim() : line.trim();
    const prevBlock = blocks.length > 0 ? blocks[blocks.length - 1] : null;

    if (
      prevBlock &&
      !prevBlock.isBlank &&
      prevBlock.isBullet &&
      leadingSpaces.length > 0 &&
      getDisplayWidth(leadingSpaces) >= prevBlock.indentWidth
    ) {
      prevBlock.text = prevBlock.text ? `${prevBlock.text} ${content}` : content;
      return;
    }

    blocks.push({
      isBlank: false,
      isBullet: false,
      prefix: leadingSpaces,
      indentWidth: getDisplayWidth(leadingSpaces),
      text: content,
    });
  });

  return blocks
    .map((block) => (block.isBlank ? "" : wrapTextWithPrefix(block.prefix, block.text, maxWidth)))
    .join("\n");
}

function getBulletPrefix(idx) {
  const bulletStyle = dom.bulletStyleSelect ? dom.bulletStyleSelect.value : "- ";
  return bulletStyle === "number" ? `${idx + 1}. ` : bulletStyle;
}

function wrapBodyLines(text, maxBodyWidth) {
  const clean = String(text || "").replace(/\r\n/g, "\n");
  if (!maxBodyWidth || maxBodyWidth <= 0) return clean;
  const limit = Math.max(10, maxBodyWidth);
  const segments = clean.split("\n");
  const out = [];

  segments.forEach((segment) => {
    const words = segment.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push("");
      return;
    }
    let currentLine = "";
    let currentWidth = 0;
    words.forEach((word) => {
      const wordWidth = getDisplayWidth(word);
      const sepWidth = currentLine ? 1 : 0;
      if (currentLine && currentWidth + sepWidth + wordWidth > limit) {
        out.push(currentLine);
        currentLine = word;
        currentWidth = wordWidth;
      } else {
        currentLine += (currentLine ? " " : "") + word;
        currentWidth += sepWidth + wordWidth;
      }
    });
    out.push(currentLine);
  });

  return out.join("\n");
}

function reflowBlockBody(text, maxBodyWidth) {
  const clean = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return "";
  const joined = clean
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
  return wrapBodyLines(joined, maxBodyWidth);
}

function findCategoryIdForPhrase(phraseId) {
  if (!phraseId) return null;
  for (const cat of state.categories) {
    if (cat.phrases.some((p) => p.id === phraseId)) {
      return cat.id;
    }
  }
  return null;
}

function buildReportHeaderText() {
  const lines = [];
  const maxWidth = getLineWrapWidth();
  const activeExam = getActiveExam();
  const structured = isStructuredExam(activeExam);
  const cfg = structured ? getStructuredConfig(activeExam) : null;

  if (structured && cfg.showDividerBanner) {
    const rule = "-".repeat(cfg.dividerLength);
    lines.push(rule);
    lines.push(cfg.dividerText);
    lines.push(rule);
  }

  const viewText = dom.viewSelect.value.trim();
  if (viewText) {
    lines.push(wrapTextWithPrefix("", viewText, maxWidth));
  }

  if (structured && dom.techniqueInput) {
    const techRaw = dom.techniqueInput.value.replace(/\r\n/g, "\n").trim();
    if (techRaw) {
      techRaw.split("\n").forEach((techLine) => {
        const trimmed = techLine.trim();
        lines.push(trimmed ? wrapTextWithPrefix("", trimmed, maxWidth) : "");
      });
    }
  }

  if (dom.includeComparisonCheck.checked) {
    if (structured && lines.length > 0) {
      lines.push("");
    }
    const rawPrefix =
      activeExam && activeExam.comparisonPrefix
        ? activeExam.comparisonPrefix.trim()
        : `Comparison with previous ${activeExam ? activeExam.name : "study"}:`;
    const compPrefix = rawPrefix.endsWith(":") ? rawPrefix : `${rawPrefix}:`;
    const compVal = dom.comparisonInput.value.trim();
    if (compVal) {
      const noDot = structured && compVal.toLowerCase() === cfg.comparisonDefault.toLowerCase();
      const suffix = noDot || compVal.endsWith(".") ? "" : ".";
      lines.push(wrapTextWithPrefix("", `${compPrefix} ${compVal}${suffix}`, maxWidth));
    } else if (structured) {
      lines.push(wrapTextWithPrefix("", `${compPrefix} ${cfg.comparisonDefault}`, maxWidth));
    } else {
      lines.push(compPrefix);
    }
  }

  return lines.join("\n");
}

function buildReportBlocksFromSelection(preserveExistingFields = true) {
  const selectedEntries = getSelectedPhraseEntries();
  const maxWidth = getLineWrapWidth();
  const structured = isStructuredExam();
  const cfg = structured ? getStructuredConfig() : null;
  const prevFieldMap = new Map();
  if (preserveExistingFields) {
    state.reportBlocks.forEach((b) => {
      if (b.phraseId && Array.isArray(b.fields) && b.fields.length > 0) {
        prevFieldMap.set(b.phraseId, b.fields);
      }
    });
  }

  return selectedEntries.map((phrase, idx) => {
    const prefixStr = structured ? cfg.itemBullet : getBulletPrefix(idx);
    const prefixWidth = getDisplayWidth(prefixStr);
    const bodyMaxWidth = maxWidth > 0 ? Math.max(10, maxWidth - prefixWidth) : 0;
    const parsed = parsePhraseTemplate(phrase.en, prevFieldMap.get(phrase.id) || null);
    return {
      id: `blk_${phrase.id}`,
      phraseId: phrase.id,
      categoryId: findCategoryIdForPhrase(phrase.id),
      text: wrapBodyLines(parsed.resolvedText, bodyMaxWidth),
      textEditedManually: false,
      templateSegments: parsed.templateSegments,
      fields: parsed.fields,
    };
  });
}

function createEmptyReportBlock(categoryId = null) {
  return {
    id: `blk_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    phraseId: null,
    categoryId: categoryId || null,
    text: "",
    textEditedManually: false,
    templateSegments: null,
    fields: [],
  };
}

function getReportOutputText() {
  const lines = [];
  const maxWidth = getLineWrapWidth();
  const activeExam = getActiveExam();
  const structured = isStructuredExam(activeExam);

  if (structured) {
    const nonEmptyImpBlocks = state.impressionBlocks.filter((b) => b.text.trim().length > 0);
    if (nonEmptyImpBlocks.length > 0) {
      const cfg = getStructuredConfig(activeExam);
      const bullet = cfg.itemBullet || "  - ";
      if (state.includeImpressionHeading) {
        lines.push("Impression:");
      }
      nonEmptyImpBlocks.forEach((impBlock) => {
        const joined = impBlock.text
          .replace(/\r\n/g, "\n")
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .join(" ");
        lines.push(wrapTextWithPrefix(bullet, joined, maxWidth));
      });
      lines.push("");
    }
  }

  const headerLines = String(state.reportHeaderText || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const hasHeader = headerLines.some((l) => l.trim().length > 0);
  if (hasHeader) {
    headerLines.forEach((line) => {
      if (line.trim() === "") {
        lines.push("");
      } else if (/^-{10,}$/.test(line.trim())) {
        lines.push(line.trim());
      } else {
        lines.push(wrapTextWithPrefix("", line, maxWidth));
      }
    });
  }

  if (structured) {
    const cfg = getStructuredConfig(activeExam);
    if (hasHeader) {
      lines.push("");
    }
    lines.push(cfg.findingsHeading);

    const colonCol = computeStructuredColonCol(state.categories);
    const validCatIds = new Set(state.categories.map((c) => c.id));
    const lastCatId = state.categories.length > 0 ? state.categories[state.categories.length - 1].id : null;
    const blocksByCat = new Map();
    state.categories.forEach((c) => blocksByCat.set(c.id, []));

    state.reportBlocks.forEach((block) => {
      if (!block.text.trim()) return;
      const targetCatId =
        block.categoryId && validCatIds.has(block.categoryId)
          ? block.categoryId
          : findCategoryIdForPhrase(block.phraseId) || lastCatId;
      if (targetCatId && blocksByCat.has(targetCatId)) {
        blocksByCat.get(targetCatId).push(block);
      }
    });

    state.categories.forEach((cat, idx) => {
      const headerLabel = formatOrganHeaderLine(idx, cat.title, colonCol);
      const organBlocks = blocksByCat.get(cat.id) || [];
      if (organBlocks.length === 0) {
        const normalText = (cat.normalText && cat.normalText.trim()) || cfg.defaultNormalText;
        lines.push(`${headerLabel} ${normalText}`);
      } else {
        lines.push(headerLabel);
        organBlocks.forEach((block) => {
          const joined = block.text
            .replace(/\r\n/g, "\n")
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .join(" ");
          lines.push(wrapTextWithPrefix(cfg.itemBullet, joined, maxWidth));
        });
      }
    });

    return lines.join("\n");
  }

  const nonEmptyBlocks = state.reportBlocks.filter((b) => b.text.trim().length > 0);
  if (hasHeader && nonEmptyBlocks.length > 0) {
    lines.push("");
  }

  nonEmptyBlocks.forEach((block, idx) => {
    const prefix = getBulletPrefix(idx);
    const joined = block.text
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join(" ");
    lines.push(wrapTextWithPrefix(prefix, joined, maxWidth));
  });

  return lines.join("\n");
}

function syncSelectedOrderFromBlocks() {
  const orderedPhraseIds = [];
  state.reportBlocks.forEach((block) => {
    if (block.phraseId && state.checkedIds.has(block.phraseId) && !orderedPhraseIds.includes(block.phraseId)) {
      orderedPhraseIds.push(block.phraseId);
    }
  });
  state.selectedOrder.forEach((id) => {
    if (state.checkedIds.has(id) && !orderedPhraseIds.includes(id)) {
      orderedPhraseIds.push(id);
    }
  });
  state.selectedOrder = orderedPhraseIds;
}

function markReportManuallyEdited() {
  state.isManuallyEdited = true;
  if (dom.manualEditBanner) {
    dom.manualEditBanner.hidden = false;
  }
}

function autoResizeTextarea(ta) {
  if (!ta) return;
  ta.style.height = "auto";
  ta.style.height = `${ta.scrollHeight}px`;
}

function clearBlockDropIndicators() {
  if (!dom.reportEditor) return;
  dom.reportEditor.querySelectorAll(".report-block").forEach((el) => {
    el.classList.remove("drop-before", "drop-after");
  });
}

function moveReportBlock(fromIdx, toIdx, focusCaret = null) {
  if (fromIdx < 0 || fromIdx >= state.reportBlocks.length) return;
  if (toIdx < 0 || toIdx >= state.reportBlocks.length || fromIdx === toIdx) return;

  pushUndoSnapshot("調整列點順序");
  const [moved] = state.reportBlocks.splice(fromIdx, 1);
  state.reportBlocks.splice(toIdx, 0, moved);
  syncSelectedOrderFromBlocks();

  const maxWidth = getLineWrapWidth();
  if (maxWidth > 0 && dom.bulletStyleSelect && dom.bulletStyleSelect.value === "number") {
    state.reportBlocks.forEach((blk, idx) => {
      const pw = getDisplayWidth(getBulletPrefix(idx));
      blk.text = reflowBlockBody(blk.text, Math.max(10, maxWidth - pw));
    });
  }

  renderReportEditor(
    focusCaret !== null
      ? { type: "block", blockId: moved.id, caret: focusCaret }
      : null
  );
}

function removeReportBlock(blockId, focusPrev = false) {
  const idx = state.reportBlocks.findIndex((b) => b.id === blockId);
  if (idx === -1) return;
  const target = state.reportBlocks[idx];

  pushUndoSnapshot("移除報告列點");
  state.reportBlocks.splice(idx, 1);
  state.selectedBlockIds.delete(blockId);
  if (state.lastSelectedBlockId === blockId) {
    state.lastSelectedBlockId = null;
  }

  if (target.phraseId && state.checkedIds.has(target.phraseId)) {
    removeCheckedId(target.phraseId);
    renderCategories();
  } else {
    markReportManuallyEdited();
  }

  let focusTarget = null;
  if (focusPrev && state.reportBlocks.length > 0) {
    const nextIdx = Math.max(0, idx - 1);
    const prevBlock = state.reportBlocks[nextIdx];
    focusTarget = { type: "block", blockId: prevBlock.id, caret: prevBlock.text.length };
  }

  renderReportEditor(focusTarget);
}

function pruneSelectedBlocks() {
  const validIds = new Set(state.reportBlocks.map((b) => b.id));
  for (const id of [...state.selectedBlockIds]) {
    if (!validIds.has(id)) {
      state.selectedBlockIds.delete(id);
    }
  }
  if (state.lastSelectedBlockId && !validIds.has(state.lastSelectedBlockId)) {
    state.lastSelectedBlockId = null;
  }
}

function updateBlockSelectionUI() {
  pruneSelectedBlocks();
  if (dom.reportEditor) {
    dom.reportEditor.querySelectorAll(".report-block").forEach((el) => {
      el.classList.toggle("is-selected", state.selectedBlockIds.has(el.dataset.blockId));
    });
  }
  const count = state.selectedBlockIds.size;
  if (dom.blockSelectionBar && dom.blockSelectionCount) {
    dom.blockSelectionBar.hidden = count === 0;
    if (count > 0) {
      dom.blockSelectionCount.textContent = `已選 ${count} 項`;
    }
  }
}

function clearBlockSelection() {
  if (state.selectedBlockIds.size === 0 && !state.lastSelectedBlockId) return;
  state.selectedBlockIds.clear();
  state.lastSelectedBlockId = null;
  updateBlockSelectionUI();
}

function selectBlockByClick(blockId, e) {
  const idx = state.reportBlocks.findIndex((b) => b.id === blockId);
  if (idx === -1) return;

  if (e && e.shiftKey && state.lastSelectedBlockId) {
    const anchorIdx = state.reportBlocks.findIndex((b) => b.id === state.lastSelectedBlockId);
    if (anchorIdx !== -1) {
      const start = Math.min(anchorIdx, idx);
      const end = Math.max(anchorIdx, idx);
      if (!(e.ctrlKey || e.metaKey)) {
        state.selectedBlockIds.clear();
      }
      for (let i = start; i <= end; i += 1) {
        state.selectedBlockIds.add(state.reportBlocks[i].id);
      }
      updateBlockSelectionUI();
      return;
    }
  }

  if (e && (e.ctrlKey || e.metaKey)) {
    if (state.selectedBlockIds.has(blockId)) {
      state.selectedBlockIds.delete(blockId);
    } else {
      state.selectedBlockIds.add(blockId);
    }
    state.lastSelectedBlockId = blockId;
    updateBlockSelectionUI();
    return;
  }

  // 單純點擊把手：若原本只選此項則取消選取，否則選取此項
  if (state.selectedBlockIds.size === 1 && state.selectedBlockIds.has(blockId)) {
    state.selectedBlockIds.clear();
    state.lastSelectedBlockId = null;
  } else {
    state.selectedBlockIds.clear();
    state.selectedBlockIds.add(blockId);
    state.lastSelectedBlockId = blockId;
  }
  updateBlockSelectionUI();
}

function reflowNumberedBlocksIfNeeded() {
  const maxWidth = getLineWrapWidth();
  if (maxWidth > 0 && dom.bulletStyleSelect && dom.bulletStyleSelect.value === "number") {
    state.reportBlocks.forEach((blk, i) => {
      const pw = getDisplayWidth(getBulletPrefix(i));
      blk.text = reflowBlockBody(blk.text, Math.max(10, maxWidth - pw));
    });
  }
}

function moveSelectedBlocksByStep(delta, focusHandleBlockId = null) {
  pruneSelectedBlocks();
  if (state.selectedBlockIds.size === 0) return;

  const blocks = [...state.reportBlocks];
  let changed = false;

  if (delta < 0) {
    if (!state.selectedBlockIds.has(blocks[0].id)) {
      for (let i = 1; i < blocks.length; i += 1) {
        if (state.selectedBlockIds.has(blocks[i].id) && !state.selectedBlockIds.has(blocks[i - 1].id)) {
          [blocks[i - 1], blocks[i]] = [blocks[i], blocks[i - 1]];
          changed = true;
        }
      }
    }
  } else if (delta > 0) {
    if (!state.selectedBlockIds.has(blocks[blocks.length - 1].id)) {
      for (let i = blocks.length - 2; i >= 0; i -= 1) {
        if (state.selectedBlockIds.has(blocks[i].id) && !state.selectedBlockIds.has(blocks[i + 1].id)) {
          [blocks[i + 1], blocks[i]] = [blocks[i], blocks[i + 1]];
          changed = true;
        }
      }
    }
  }

  if (!changed) return;

  pushUndoSnapshot("調整列點順序");
  state.reportBlocks = blocks;
  syncSelectedOrderFromBlocks();
  reflowNumberedBlocksIfNeeded();
  renderReportEditor(
    focusHandleBlockId ? { type: "handle", blockId: focusHandleBlockId } : null
  );
}

function deleteSelectedBlocks() {
  pruneSelectedBlocks();
  const count = state.selectedBlockIds.size;
  if (count === 0) return;

  pushUndoSnapshot(count > 1 ? `移除 ${count} 項列點` : "移除報告列點");
  const removedBlocks = state.reportBlocks.filter((b) => state.selectedBlockIds.has(b.id));
  state.reportBlocks = state.reportBlocks.filter((b) => !state.selectedBlockIds.has(b.id));
  state.selectedBlockIds.clear();
  state.lastSelectedBlockId = null;

  let uncheckedAny = false;
  removedBlocks.forEach((b) => {
    if (b.phraseId && state.checkedIds.has(b.phraseId)) {
      removeCheckedId(b.phraseId);
      uncheckedAny = true;
    }
  });
  if (uncheckedAny) {
    renderCategories();
  } else {
    markReportManuallyEdited();
  }

  reflowNumberedBlocksIfNeeded();
  renderReportEditor();
  showToast(`已移除 ${count} 項列點`);
}

function reflowReportEditorBlocks(width) {
  const headerLines = String(state.reportHeaderText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => (line.trim() === "" ? "" : wrapTextWithPrefix("", line, width)));
  const nextHeader = headerLines.join("\n");

  const nextBlocks = state.reportBlocks.map((block, idx) => {
    const prefixWidth = getDisplayWidth(getBulletPrefix(idx));
    const bodyMaxWidth = width > 0 ? Math.max(10, width - prefixWidth) : 0;
    return {
      ...block,
      text: reflowBlockBody(block.text, bodyMaxWidth),
    };
  });

  const changed =
    nextHeader !== state.reportHeaderText ||
    nextBlocks.some((b, i) => b.text !== state.reportBlocks[i].text);

  return { changed, nextHeader, nextBlocks };
}

let activeFieldPopover = null;
let fieldPopoverCloseTimer = null;

function cancelFieldPopoverCloseTimer() {
  if (fieldPopoverCloseTimer) {
    clearTimeout(fieldPopoverCloseTimer);
    fieldPopoverCloseTimer = null;
  }
}

function scheduleFieldPopoverClose(delay = 220) {
  cancelFieldPopoverCloseTimer();
  fieldPopoverCloseTimer = setTimeout(() => {
    closeFieldPopover();
  }, delay);
}

function closeFieldPopover() {
  cancelFieldPopoverCloseTimer();
  if (activeFieldPopover && activeFieldPopover.el) {
    activeFieldPopover.el.remove();
  }
  activeFieldPopover = null;
}

function findFieldRangesInBlockText(block) {
  const ranges = [];
  if (!block || !Array.isArray(block.fields) || block.fields.length === 0) return ranges;
  const text = String(block.text || "");
  let searchPos = 0;

  block.fields.forEach((field) => {
    const val = String(field.value || "");
    if (!val) return;
    const pattern = escapeRegExp(val).replace(/\s+/g, "\\s+");
    const regex = new RegExp(pattern, "g");
    regex.lastIndex = searchPos;
    const match = regex.exec(text);
    if (match) {
      ranges.push({
        fieldId: field.id,
        start: match.index,
        end: match.index + match[0].length,
      });
      searchPos = match.index + match[0].length;
    }
  });

  return ranges;
}

function syncBlankFieldsFromBlockText(block) {
  if (!block || !Array.isArray(block.templateSegments) || !Array.isArray(block.fields)) return;
  const blankFields = block.fields.filter((f) => f.kind === "blank");
  if (blankFields.length === 0) return;

  const text = String(block.text || "");
  const fieldMap = new Map(block.fields.map((f) => [f.id, f]));
  const parts = [];
  const captureOrder = [];

  block.templateSegments.forEach((seg) => {
    if (seg.type === "text") {
      parts.push(escapeRegExp(seg.text).replace(/\s+/g, "\\s+"));
    } else {
      const f = fieldMap.get(seg.fieldId);
      if (f && f.kind === "blank") {
        parts.push("(.*?)");
        captureOrder.push(f);
      } else if (f) {
        parts.push(escapeRegExp(String(f.value || "")).replace(/\s+/g, "\\s+"));
      }
    }
  });

  try {
    const fullRegex = new RegExp(`^${parts.join("")}$`, "s");
    const m = fullRegex.exec(text);
    if (m) {
      captureOrder.forEach((f, idx) => {
        const captured = (m[idx + 1] || "").replace(/\s*\n\s*/g, " ");
        f.value = captured;
      });
    }
  } catch {
    // ignore regex errors
  }
}

function renderBlockBackdrop(backdropEl, block) {
  if (!backdropEl) return;
  backdropEl.innerHTML = "";
  const text = String(block.text || "");
  const ranges = findFieldRangesInBlockText(block);
  const fieldMap = new Map((block.fields || []).map((f) => [f.id, f]));

  if (ranges.length === 0) {
    backdropEl.textContent = text + (text.endsWith("\n") ? " " : "");
    return;
  }

  let cursor = 0;
  ranges.forEach((r) => {
    if (r.start > cursor) {
      backdropEl.appendChild(document.createTextNode(text.slice(cursor, r.start)));
    }
    const field = fieldMap.get(r.fieldId);
    const span = document.createElement("span");
    if (field && field.kind === "blank") {
      const isFilled = field.value && field.value !== field.placeholder;
      span.className = `inline-var-mark inline-blank-mark${isFilled ? " is-filled" : ""}`;
    } else {
      span.className = "inline-var-mark";
    }
    span.dataset.fieldId = r.fieldId;
    span.textContent = text.slice(r.start, r.end);
    backdropEl.appendChild(span);
    cursor = r.end;
  });

  if (cursor < text.length) {
    backdropEl.appendChild(document.createTextNode(text.slice(cursor)));
  }
  if (text.endsWith("\n")) {
    backdropEl.appendChild(document.createTextNode(" "));
  }
}

function renderFieldPopoverHighlight() {
  if (!activeFieldPopover || !activeFieldPopover.el) return;
  const items = activeFieldPopover.el.querySelectorAll(".field-popover-item");
  items.forEach((el, idx) => {
    const isKbActive = idx === activeFieldPopover.activeOptionIndex;
    el.classList.toggle("is-kb-active", isKbActive);
    if (isKbActive) {
      el.scrollIntoView({ block: "nearest" });
    }
  });
}

function getAllReportFieldEntries() {
  const entries = [];
  state.reportBlocks.forEach((block, blockIdx) => {
    const ranges = findFieldRangesInBlockText(block);
    ranges.forEach((r) => {
      entries.push({
        blockIdx,
        blockId: block.id,
        fieldId: r.fieldId,
        start: r.start,
        end: r.end,
      });
    });
  });
  return entries;
}

function focusFieldAndOpenPopover(blockId, fieldId) {
  if (!dom.reportEditor) return false;
  const block = state.reportBlocks.find((b) => b.id === blockId);
  if (!block) return false;
  const field = (block.fields || []).find((f) => f.id === fieldId);
  const ranges = findFieldRangesInBlockText(block);
  const range = ranges.find((r) => r.fieldId === fieldId);
  if (!range) return false;

  const blockEl = dom.reportEditor.querySelector(`.report-block[data-block-id="${CSS.escape(blockId)}"]`);
  if (!blockEl) return false;
  const inputEl = blockEl.querySelector(".report-block-input");
  const mark = blockEl.querySelector(`.inline-var-mark[data-field-id="${CSS.escape(fieldId)}"]`);
  if (!inputEl || !mark) return false;

  inputEl.focus();
  blockEl.scrollIntoView({ block: "nearest" });

  if (field && field.kind === "blank") {
    closeFieldPopover();
    inputEl.setSelectionRange(range.start, range.end);
    return true;
  }

  inputEl.setSelectionRange(range.start, range.start);
  const rects = mark.getClientRects();
  const rect = rects.length > 0 ? rects[0] : mark.getBoundingClientRect();
  openFieldPopoverAtRect(blockId, fieldId, rect);
  return true;
}

function jumpToAdjacentField(currentBlockId, currentCaret, direction = 1) {
  const all = getAllReportFieldEntries();
  if (all.length === 0) return false;

  let target = null;

  // 1. 若目前已有開啟中的變數選單，直接跳至下一個／上一個變數
  if (activeFieldPopover) {
    const curGlobalIdx = all.findIndex(
      (e) => e.blockId === activeFieldPopover.blockId && e.fieldId === activeFieldPopover.fieldId
    );
    if (curGlobalIdx !== -1) {
      const nextIdx = (curGlobalIdx + direction + all.length) % all.length;
      target = all[nextIdx];
    }
  }

  // 2. 若游標正停留在某個變數內，跳至下一個／上一個變數
  if (!target && currentBlockId) {
    const insideIdx = all.findIndex(
      (e) => e.blockId === currentBlockId && currentCaret >= e.start && currentCaret <= e.end
    );
    if (insideIdx !== -1) {
      const nextIdx = (insideIdx + direction + all.length) % all.length;
      target = all[nextIdx];
    }
  }

  // 3. 若目前列點本身含有變數（例如剛插入片語游標在句尾），優先跳至該列點內的變數
  if (!target && currentBlockId) {
    const inBlock = all.filter((e) => e.blockId === currentBlockId);
    if (inBlock.length > 0) {
      if (direction > 0) {
        target = inBlock.find((e) => e.start > currentCaret) || inBlock[0];
      } else {
        target = [...inBlock].reverse().find((e) => e.end < currentCaret) || inBlock[inBlock.length - 1];
      }
    }
  }

  // 4. 否則跳至下一個／上一個含變數的列點
  if (!target) {
    const curBlockIdx = currentBlockId ? state.reportBlocks.findIndex((b) => b.id === currentBlockId) : -1;
    if (direction > 0) {
      target = all.find((e) => e.blockIdx > curBlockIdx) || all[0];
    } else {
      target = [...all].reverse().find((e) => e.blockIdx < curBlockIdx) || all[all.length - 1];
    }
  }

  if (!target) return false;
  return focusFieldAndOpenPopover(target.blockId, target.fieldId);
}

function setBlockFieldOption(blockId, fieldId, nextIndex, { restoreCaret = false, keepActiveOptionIndex = null } = {}) {
  const blockIdx = state.reportBlocks.findIndex((b) => b.id === blockId);
  if (blockIdx === -1) return;
  const block = state.reportBlocks[blockIdx];
  const field = (block.fields || []).find((f) => f.id === fieldId);
  if (!field || !field.options.length) return;

  const safeIdx = ((nextIndex % field.options.length) + field.options.length) % field.options.length;
  const prevIndices = Array.isArray(field.selectedIndices) ? [...field.selectedIndices] : [field.selectedIndex || 0];
  let nextIndices;

  if (field.multi) {
    if (prevIndices.includes(safeIdx)) {
      if (prevIndices.length <= 1) {
        return; // 至少保留一項
      }
      nextIndices = prevIndices.filter((i) => i !== safeIdx);
    } else {
      nextIndices = [...prevIndices, safeIdx].sort((a, b) => a - b);
    }
  } else {
    nextIndices = [safeIdx];
  }

  const oldVal = field.value;
  const newVal = formatFieldValues(field.options, nextIndices);
  if (oldVal === newVal) {
    if (!field.multi) {
      closeFieldPopover();
      if (restoreCaret) {
        const ranges = findFieldRangesInBlockText(block);
        const curRange = ranges.find((r) => r.fieldId === fieldId);
        focusEditorTarget({ type: "block", blockId, caret: curRange ? curRange.end : block.text.length });
      }
    }
    return;
  }

  pushUndoSnapshot("切換片語變數");
  const prevRanges = findFieldRangesInBlockText(block);
  const targetRange = prevRanges.find((r) => r.fieldId === fieldId);

  field.selectedIndices = nextIndices;
  field.selectedIndex = nextIndices[0];
  field.value = newVal;

  const maxWidth = getLineWrapWidth();
  const prefixStr = isStructuredExam() ? getStructuredConfig().itemBullet : getBulletPrefix(blockIdx);
  const prefixWidth = getDisplayWidth(prefixStr);
  const bodyMaxWidth = maxWidth > 0 ? Math.max(10, maxWidth - prefixWidth) : 0;

  if (block.templateSegments && !block.textEditedManually) {
    const resolved = renderTemplateSegments(block.templateSegments, block.fields);
    block.text = wrapBodyLines(resolved, bodyMaxWidth);
  } else if (targetRange) {
    const updatedRaw = `${block.text.slice(0, targetRange.start)}${newVal}${block.text.slice(targetRange.end)}`;
    block.text = reflowBlockBody(updatedRaw, bodyMaxWidth);
  }

  const nextRanges = findFieldRangesInBlockText(block);
  const nextRange = nextRanges.find((r) => r.fieldId === fieldId);

  if (field.multi) {
    const prevPos =
      activeFieldPopover && activeFieldPopover.el
        ? { left: activeFieldPopover.el.style.left, top: activeFieldPopover.el.style.top }
        : null;
    renderReportEditor(
      restoreCaret
        ? { type: "block", blockId, caret: nextRange ? nextRange.start : 0, preventScroll: true }
        : null
    );
    const mark = dom.reportEditor
      ? dom.reportEditor.querySelector(
          `.report-block[data-block-id="${CSS.escape(blockId)}"] .inline-var-mark[data-field-id="${CSS.escape(fieldId)}"]`
        )
      : null;
    const rect = mark ? mark.getClientRects()[0] || mark.getBoundingClientRect() : null;
    if (rect) {
      openFieldPopoverAtRect(blockId, fieldId, rect, keepActiveOptionIndex !== null ? keepActiveOptionIndex : safeIdx);
      if (prevPos && activeFieldPopover && activeFieldPopover.el) {
        activeFieldPopover.el.style.left = prevPos.left;
        activeFieldPopover.el.style.top = prevPos.top;
      }
    }
  } else {
    closeFieldPopover();
    renderReportEditor(
      restoreCaret
        ? { type: "block", blockId, caret: nextRange ? nextRange.end : block.text.length, preventScroll: true }
        : null
    );
  }
}

function openFieldPopoverAtRect(blockId, fieldId, rect, initialActiveOptionIndex = null) {
  cancelFieldPopoverCloseTimer();
  if (activeFieldPopover && activeFieldPopover.blockId === blockId && activeFieldPopover.fieldId === fieldId) {
    return;
  }
  closeFieldPopover();

  const block = state.reportBlocks.find((b) => b.id === blockId);
  if (!block) return;
  const field = (block.fields || []).find((f) => f.id === fieldId);
  if (!field || field.options.length === 0) return;

  const selectedSet = new Set(
    Array.isArray(field.selectedIndices) ? field.selectedIndices : [field.selectedIndex || 0]
  );
  const activeOptIdx =
    typeof initialActiveOptionIndex === "number" &&
    initialActiveOptionIndex >= 0 &&
    initialActiveOptionIndex < field.options.length
      ? initialActiveOptionIndex
      : field.selectedIndex || 0;

  const pop = document.createElement("div");
  pop.className = "field-popover";
  pop.setAttribute("role", "listbox");
  if (field.multi) {
    pop.setAttribute("aria-multiselectable", "true");
    const hdr = document.createElement("div");
    hdr.className = "field-popover-header";
    hdr.textContent = "可複選（Space 勾選 · Enter 完成）";
    pop.appendChild(hdr);
  }

  pop.addEventListener("mouseenter", () => {
    cancelFieldPopoverCloseTimer();
  });
  pop.addEventListener("mouseleave", () => {
    scheduleFieldPopoverClose(180);
  });

  field.options.forEach((opt, optIdx) => {
    const isSelected = selectedSet.has(optIdx);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `field-popover-item${isSelected ? " is-selected" : ""}${optIdx === activeOptIdx ? " is-kb-active" : ""}`;
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", String(isSelected));

    if (field.multi) {
      const box = document.createElement("span");
      box.className = "field-popover-box";
      box.textContent = "✓";
      box.setAttribute("aria-hidden", "true");
      btn.appendChild(box);
    }

    const labelSpan = document.createElement("span");
    labelSpan.textContent = opt;
    btn.appendChild(labelSpan);

    if (!field.multi && isSelected) {
      const check = document.createElement("span");
      check.className = "field-popover-check";
      check.textContent = "✓";
      btn.appendChild(check);
    }

    btn.addEventListener("mouseenter", () => {
      if (activeFieldPopover) {
        activeFieldPopover.activeOptionIndex = optIdx;
        renderFieldPopoverHighlight();
      }
    });
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      setBlockFieldOption(blockId, fieldId, optIdx, { restoreCaret: false, keepActiveOptionIndex: optIdx });
    });
    pop.appendChild(btn);
  });

  const footer = document.createElement("div");
  footer.className = "field-popover-footer";
  footer.textContent = field.multi ? "↑↓ 移動 · Space 勾選 · Tab 下一個" : "↑↓ 選擇 · Enter 套用 · Tab 下一個";
  pop.appendChild(footer);

  document.body.appendChild(pop);

  const popRect = pop.getBoundingClientRect();
  let left = rect.left;
  if (left + popRect.width > window.innerWidth - 8) {
    left = Math.max(8, window.innerWidth - popRect.width - 8);
  }
  let top = rect.bottom + 4;
  if (top + popRect.height > window.innerHeight - 8) {
    top = Math.max(8, rect.top - popRect.height - 4);
  }
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;

  activeFieldPopover = {
    blockId,
    fieldId,
    el: pop,
    activeOptionIndex: activeOptIdx,
    optionCount: field.options.length,
    multi: Boolean(field.multi),
  };
}

function getHoveredFieldInBackdrop(backdropEl, clientX, clientY) {
  if (!backdropEl) return null;
  const marks = backdropEl.querySelectorAll(".inline-var-mark");
  for (const mark of marks) {
    const rects = mark.getClientRects();
    for (const r of rects) {
      if (
        clientX >= r.left - 2 &&
        clientX <= r.right + 2 &&
        clientY >= r.top - 2 &&
        clientY <= r.bottom + 2
      ) {
        return { fieldId: mark.dataset.fieldId, rect: r };
      }
    }
  }
  return null;
}

function openFieldPopoverForCaret(block, inputEl, backdropEl, fromClick = false) {
  if (!inputEl || !backdropEl) return;
  if (inputEl.selectionStart !== inputEl.selectionEnd) {
    closeFieldPopover();
    return;
  }
  const caret = inputEl.selectionStart;
  const ranges = findFieldRangesInBlockText(block);
  const hit = ranges.find((r) => caret >= r.start && caret <= r.end);
  if (!hit) {
    if (activeFieldPopover && activeFieldPopover.blockId === block.id) {
      closeFieldPopover();
    }
    return;
  }
  const field = (block.fields || []).find((f) => f.id === hit.fieldId);
  if (field && field.kind === "blank") {
    closeFieldPopover();
    if (fromClick && field.value === field.placeholder) {
      inputEl.setSelectionRange(hit.start, hit.end);
    }
    return;
  }
  const mark = backdropEl.querySelector(`.inline-var-mark[data-field-id="${CSS.escape(hit.fieldId)}"]`);
  if (!mark) return;
  const rects = mark.getClientRects();
  const rect = rects.length > 0 ? rects[0] : mark.getBoundingClientRect();
  openFieldPopoverAtRect(block.id, hit.fieldId, rect);
}

function focusEditorTarget(target) {
  if (!dom.reportEditor || !target) return;
  const focusOpts = target.preventScroll ? { preventScroll: true } : undefined;
  if (target.type === "header") {
    const headerInput = dom.reportEditor.querySelector(".report-header-input");
    if (headerInput) {
      headerInput.focus(focusOpts);
      const pos = typeof target.caret === "number" ? target.caret : headerInput.value.length;
      headerInput.setSelectionRange(pos, pos);
    }
    return;
  }
  if (target.type === "block") {
    const blockInput = dom.reportEditor.querySelector(
      `.report-block[data-block-id="${CSS.escape(target.blockId)}"] .report-block-input`
    );
    if (blockInput) {
      blockInput.focus(focusOpts);
      const pos = typeof target.caret === "number" ? Math.min(target.caret, blockInput.value.length) : blockInput.value.length;
      blockInput.setSelectionRange(pos, pos);
    }
    return;
  }
  if (target.type === "handle") {
    const handleEl = dom.reportEditor.querySelector(
      `.report-block[data-block-id="${CSS.escape(target.blockId)}"] .report-block-handle`
    );
    if (handleEl) {
      handleEl.focus(focusOpts);
    }
    return;
  }
  if (target.type === "field") {
    const fieldEl = dom.reportEditor.querySelector(
      `.report-block[data-block-id="${CSS.escape(target.blockId)}"] .report-field-chip[data-field-id="${CSS.escape(target.fieldId)}"]`
    );
    if (fieldEl) {
      fieldEl.focus(focusOpts);
    }
  }
}

function addCustomFindingToOrgan(categoryId) {
  pushUndoSnapshot("新增器官發現");
  const newBlock = createEmptyReportBlock(categoryId);
  state.reportBlocks.push(newBlock);
  markReportManuallyEdited();
  renderCategories();
  renderReportEditor({ type: "block", blockId: newBlock.id, caret: 0 });
}

function resetOrganToNormal(categoryId) {
  const cat = state.categories.find((c) => c.id === categoryId);
  if (!cat) return;
  const hasAny =
    cat.phrases.some((p) => state.checkedIds.has(p.id)) ||
    state.reportBlocks.some((b) => b.categoryId === categoryId);
  if (!hasAny) return;

  pushUndoSnapshot(`重設 ${cat.title} 為正常`);
  cat.phrases.forEach((p) => removeCheckedId(p.id));
  state.reportBlocks = state.reportBlocks.filter((b) => b.categoryId !== categoryId);
  renderCategories();
  renderReportEditor();
  showToast(`已重設 ${cat.title} 為 ${getStructuredConfig().defaultNormalText}`);
}

function renderReportEditor(focusTarget = null) {
  if (!dom.reportEditor) return;
  const prevScrollTop = dom.reportEditor.scrollTop;
  const prevScrollLeft = dom.reportEditor.scrollLeft;
  closeReportAutocomplete();
  closeFieldPopover();
  dom.reportEditor.innerHTML = "";
  const structured = isStructuredExam();
  const structuredCfg = structured ? getStructuredConfig() : null;

  // 1. 頂部標頭區（Projection / View & Comparison，或 CT/MRI 分隔線 + Protocol + Comparison）
  const headerWrap = document.createElement("div");
  headerWrap.className = "report-header-block";

  const headerInput = document.createElement("textarea");
  headerInput.className = "report-header-input";
  headerInput.rows = 1;
  headerInput.spellcheck = false;
  headerInput.value = state.reportHeaderText;
  headerInput.placeholder = structured ? "CT study of abdomen without and with contrast medium:" : "Chest PA view:";
  headerInput.setAttribute("aria-label", "報告標頭（投照方式與前期比較）");

  headerInput.addEventListener("focus", () => {
    clearBlockSelection();
  });

  headerInput.addEventListener("input", () => {
    state.reportHeaderText = headerInput.value;
    autoResizeTextarea(headerInput);
    markReportManuallyEdited();
    scheduleLiveReportSync(false);
  });

  headerInput.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (jumpToAdjacentField(null, 0, e.shiftKey ? -1 : 1)) {
        e.preventDefault();
        return;
      }
    }
    if (e.key === "ArrowDown" && !e.shiftKey && !e.altKey) {
      const afterCaret = headerInput.value.slice(headerInput.selectionEnd);
      if (!afterCaret.includes("\n") && state.reportBlocks.length > 0) {
        e.preventDefault();
        focusEditorTarget({ type: "block", blockId: state.reportBlocks[0].id, caret: 0 });
      }
    }
  });

  headerWrap.appendChild(headerInput);
  dom.reportEditor.appendChild(headerWrap);

  // 2. 建立單一可拖曳與編輯的列點區塊元素（條列式與器官對齊式共用）
  const buildBlockElement = (block, idx, customPrefix = null) => {
    const blockEl = document.createElement("div");
    blockEl.className = `report-block${state.selectedBlockIds.has(block.id) ? " is-selected" : ""}`;
    blockEl.dataset.blockId = block.id;
    blockEl.draggable = false;

    const handle = document.createElement("span");
    handle.className = "report-block-handle";
    handle.textContent = "⋮⋮";
    handle.tabIndex = 0;
    handle.title = "點選（Ctrl / Shift 可多選），拖曳或 Alt+↑↓ 移動，Delete 刪除";
    handle.setAttribute("role", "button");
    handle.setAttribute("aria-label", `選取、拖曳或移除第 ${idx + 1} 項`);

    handle.addEventListener("mousedown", () => {
      blockEl.draggable = true;
    });
    handle.addEventListener("mouseup", () => {
      blockEl.draggable = false;
    });
    handle.addEventListener("click", (e) => {
      e.stopPropagation();
      handle.focus();
      selectBlockByClick(block.id, e);
    });
    handle.addEventListener("keydown", (e) => {
      const curIdx = state.reportBlocks.findIndex((b) => b.id === block.id);
      if (curIdx === -1) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        if (state.selectedBlockIds.size > 0 && state.selectedBlockIds.has(block.id)) {
          deleteSelectedBlocks();
        } else {
          removeReportBlock(block.id, true);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        clearBlockSelection();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        state.reportBlocks.forEach((b) => state.selectedBlockIds.add(b.id));
        state.lastSelectedBlockId = block.id;
        updateBlockSelectionUI();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowUp") {
        e.preventDefault();
        if (!state.selectedBlockIds.has(block.id)) {
          state.selectedBlockIds.clear();
          state.selectedBlockIds.add(block.id);
          state.lastSelectedBlockId = block.id;
        }
        moveSelectedBlocksByStep(-1, block.id);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowDown") {
        e.preventDefault();
        if (!state.selectedBlockIds.has(block.id)) {
          state.selectedBlockIds.clear();
          state.selectedBlockIds.add(block.id);
          state.lastSelectedBlockId = block.id;
        }
        moveSelectedBlocksByStep(1, block.id);
        return;
      }
      if (e.key === "ArrowUp" && curIdx > 0) {
        e.preventDefault();
        const prevBlock = state.reportBlocks[curIdx - 1];
        if (e.shiftKey) {
          state.selectedBlockIds.add(block.id);
          state.selectedBlockIds.add(prevBlock.id);
          state.lastSelectedBlockId = prevBlock.id;
          updateBlockSelectionUI();
        }
        focusEditorTarget({ type: "handle", blockId: prevBlock.id });
        return;
      }
      if (e.key === "ArrowDown" && curIdx < state.reportBlocks.length - 1) {
        e.preventDefault();
        const nextBlock = state.reportBlocks[curIdx + 1];
        if (e.shiftKey) {
          state.selectedBlockIds.add(block.id);
          state.selectedBlockIds.add(nextBlock.id);
          state.lastSelectedBlockId = nextBlock.id;
          updateBlockSelectionUI();
        }
        focusEditorTarget({ type: "handle", blockId: nextBlock.id });
      }
    });

    const blockRow = document.createElement("div");
    blockRow.className = "report-block-row";

    blockRow.appendChild(handle);

    const prefixText = customPrefix !== null ? customPrefix : getBulletPrefix(idx);
    if (prefixText) {
      const prefixEl = document.createElement("span");
      prefixEl.className = "report-block-prefix";
      prefixEl.textContent = prefixText;
      prefixEl.addEventListener("click", (e) => {
        e.stopPropagation();
        handle.focus();
        selectBlockByClick(block.id, e);
      });
      blockRow.appendChild(prefixEl);
    }

    const inputWrap = document.createElement("div");
    inputWrap.className = "report-block-input-wrap";

    const hasFields = Array.isArray(block.fields) && block.fields.length > 0;
    let backdropEl = null;
    if (hasFields) {
      backdropEl = document.createElement("div");
      backdropEl.className = "report-block-backdrop";
      backdropEl.setAttribute("aria-hidden", "true");
      renderBlockBackdrop(backdropEl, block);
      inputWrap.appendChild(backdropEl);
    }

    const input = document.createElement("textarea");
    input.className = "report-block-input";
    input.rows = 1;
    input.spellcheck = false;
    input.value = block.text;
    input.placeholder =
      idx === 0 && state.reportBlocks.length === 1
        ? "輸入報告發現（輸入關鍵字可觸發候選片語）..."
        : "輸入發現項目...";
    input.setAttribute("aria-label", `報告第 ${idx + 1} 項`);

    input.addEventListener("focus", () => {
      clearBlockSelection();
      if (structured) highlightLinkedImpressionBlock(block.id, true);
    });

    if (structured) {
      blockEl.addEventListener("mouseenter", () => highlightLinkedImpressionBlock(block.id, true));
      blockEl.addEventListener("mouseleave", () => highlightLinkedImpressionBlock(block.id, false));
    }

    input.addEventListener("input", () => {
      block.text = input.value;
      block.textEditedManually = true;
      syncBlankFieldsFromBlockText(block);
      autoResizeTextarea(input);
      if (backdropEl) {
        renderBlockBackdrop(backdropEl, block);
      }
      closeFieldPopover();
      markReportManuallyEdited();
      syncAutoImpressionFromFindings(false);
      updateReportAutocomplete(block.id, input);
      scheduleLiveReportSync(false);
    });

    input.addEventListener("click", () => {
      closeReportAutocomplete();
      if (backdropEl) {
        openFieldPopoverForCaret(block, input, backdropEl, true);
      }
    });

    input.addEventListener("keyup", (e) => {
      if (backdropEl && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
        openFieldPopoverForCaret(block, input, backdropEl, false);
      }
    });

    if (backdropEl) {
      input.addEventListener("mousemove", (e) => {
        if (state.draggingBlockIds.length > 0 || e.buttons !== 0) return;
        const hovered = getHoveredFieldInBackdrop(backdropEl, e.clientX, e.clientY);
        const hoveredField = hovered
          ? (block.fields || []).find((f) => f.id === hovered.fieldId)
          : null;
        if (hovered && (!hoveredField || hoveredField.kind !== "blank")) {
          input.classList.add("is-hovering-var");
          openFieldPopoverAtRect(block.id, hovered.fieldId, hovered.rect);
        } else {
          input.classList.remove("is-hovering-var");
          if (activeFieldPopover && activeFieldPopover.blockId === block.id) {
            scheduleFieldPopoverClose(180);
          }
        }
      });

      input.addEventListener("mouseleave", () => {
        input.classList.remove("is-hovering-var");
        if (activeFieldPopover && activeFieldPopover.blockId === block.id) {
          scheduleFieldPopoverClose(200);
        }
      });
    }

    input.addEventListener("blur", () => {
      closeReportAutocomplete();
      if (structured) highlightLinkedImpressionBlock(block.id, false);
      if (activeFieldPopover && activeFieldPopover.blockId === block.id) {
        scheduleFieldPopoverClose(160);
      }
    });

    input.addEventListener("paste", (e) => {
      const pasted = e.clipboardData ? e.clipboardData.getData("text/plain") : "";
      if (!pasted || !pasted.includes("\n")) return;
      const lines = pasted
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const looksLikeBullets = lines.length > 1 && lines.some((l) => /^(?:[-•*]\s+|\d+\.\s+)/.test(l));
      if (!looksLikeBullets) return;

      e.preventDefault();
      pushUndoSnapshot("貼上多筆列點");
      const cleaned = lines.map((l) => l.replace(/^(?:[-•*]\s+|\d+\.\s+)/, "").trim()).filter(Boolean);
      if (cleaned.length === 0) return;

      const curIdx = state.reportBlocks.findIndex((b) => b.id === block.id);
      if (curIdx === -1) return;

      const maxWidth = getLineWrapWidth();
      const firstPrefixWidth = getDisplayWidth(getBulletPrefix(curIdx));
      const before = input.value.slice(0, input.selectionStart);
      const after = input.value.slice(input.selectionEnd);
      block.text = wrapBodyLines(
        `${before}${cleaned[0]}`,
        maxWidth > 0 ? Math.max(10, maxWidth - firstPrefixWidth) : 0
      );

      const newBlocks = cleaned.slice(1).map((lineText, offset) => {
        const nextPrefixWidth = getDisplayWidth(getBulletPrefix(curIdx + 1 + offset));
        const suffix = offset === cleaned.length - 2 ? after : "";
        const nb = createEmptyReportBlock();
        nb.text = wrapBodyLines(
          `${lineText}${suffix}`,
          maxWidth > 0 ? Math.max(10, maxWidth - nextPrefixWidth) : 0
        );
        return nb;
      });
      state.reportBlocks.splice(curIdx + 1, 0, ...newBlocks);
      markReportManuallyEdited();
      const lastInserted = newBlocks[newBlocks.length - 1] || block;
      renderReportEditor({ type: "block", blockId: lastInserted.id, caret: lastInserted.text.length });
    });

    input.addEventListener("keydown", (e) => {
      // 1. 候選片語選單開啟時優先由選單處理鍵盤操作
      if (dom.reportAutocomplete && !dom.reportAutocomplete.hidden && state.reportAc.items.length > 0) {
        const count = state.reportAc.items.length;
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
          return;
        }
      }

      // 1.5 變數選單開啟時：↑↓ 選擇、Enter 套用 / 完成、Space 複選勾選、Tab 跳下一個變數
      if (activeFieldPopover && activeFieldPopover.blockId === block.id) {
        const optCount = activeFieldPopover.optionCount || 0;
        if (e.key === "ArrowDown" && optCount > 0 && !e.altKey) {
          e.preventDefault();
          activeFieldPopover.activeOptionIndex = (activeFieldPopover.activeOptionIndex + 1) % optCount;
          renderFieldPopoverHighlight();
          return;
        }
        if (e.key === "ArrowUp" && optCount > 0 && !e.altKey) {
          e.preventDefault();
          activeFieldPopover.activeOptionIndex = (activeFieldPopover.activeOptionIndex - 1 + optCount) % optCount;
          renderFieldPopoverHighlight();
          return;
        }
        if (e.key === " " && activeFieldPopover.multi && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setBlockFieldOption(activeFieldPopover.blockId, activeFieldPopover.fieldId, activeFieldPopover.activeOptionIndex, {
            restoreCaret: true,
            keepActiveOptionIndex: activeFieldPopover.activeOptionIndex,
          });
          return;
        }
        if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          if (activeFieldPopover.multi) {
            closeFieldPopover();
          } else {
            setBlockFieldOption(activeFieldPopover.blockId, activeFieldPopover.fieldId, activeFieldPopover.activeOptionIndex, {
              restoreCaret: true,
            });
          }
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeFieldPopover();
          return;
        }
      }

      // 1.8 Tab / Shift+Tab 跳至下一個或上一個變數
      if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (jumpToAdjacentField(block.id, input.selectionStart, e.shiftKey ? -1 : 1)) {
          e.preventDefault();
          return;
        }
      }

      const curIdx = state.reportBlocks.findIndex((b) => b.id === block.id);
      if (curIdx === -1) return;

      // 2. Alt+↑ / Alt+↓ 快速上下移動列點順序
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowUp") {
        e.preventDefault();
        if (curIdx > 0) {
          moveReportBlock(curIdx, curIdx - 1, input.selectionStart);
        }
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowDown") {
        e.preventDefault();
        if (curIdx < state.reportBlocks.length - 1) {
          moveReportBlock(curIdx, curIdx + 1, input.selectionStart);
        }
        return;
      }

      // 3. Enter 分割或新增下一個列點（Shift+Enter 保留區塊內換行）
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const start = input.selectionStart;
        const end = input.selectionEnd;
        const before = input.value.slice(0, start);
        const after = input.value.slice(end);
        pushUndoSnapshot("新增報告列點");
        block.text = before;
        const nextBlock = createEmptyReportBlock(block.categoryId || null);
        nextBlock.text = after.replace(/^\n/, "");
        state.reportBlocks.splice(curIdx + 1, 0, nextBlock);
        markReportManuallyEdited();
        renderReportEditor({ type: "block", blockId: nextBlock.id, caret: 0 });
        return;
      }

      // 4. Backspace 於開頭：空白區塊直接刪除，非空白區塊與上一區塊合併
      if (e.key === "Backspace" && input.selectionStart === 0 && input.selectionEnd === 0) {
        if (block.text.length === 0) {
          e.preventDefault();
          removeReportBlock(block.id, true);
          return;
        }
        if (curIdx > 0) {
          const prevBlock = state.reportBlocks[curIdx - 1];
          if (!structured || prevBlock.categoryId === block.categoryId) {
            e.preventDefault();
            pushUndoSnapshot("合併報告列點");
            const prevLen = prevBlock.text.length;
            const joiner = prevBlock.text && !prevBlock.text.endsWith(" ") && !block.text.startsWith(" ") ? " " : "";
            prevBlock.text = `${prevBlock.text}${joiner}${block.text}`;
            const removed = state.reportBlocks.splice(curIdx, 1)[0];
            if (removed.phraseId && state.checkedIds.has(removed.phraseId)) {
              removeCheckedId(removed.phraseId);
              renderCategories();
            }
            markReportManuallyEdited();
            renderReportEditor({ type: "block", blockId: prevBlock.id, caret: prevLen + joiner.length });
            return;
          }
        }
      }

      // 5. ArrowUp / ArrowDown 跨區塊移動游標
      if (e.key === "ArrowUp" && !e.shiftKey && !e.altKey) {
        const beforeCaret = input.value.slice(0, input.selectionStart);
        if (!beforeCaret.includes("\n")) {
          e.preventDefault();
          if (curIdx > 0) {
            const prevBlock = state.reportBlocks[curIdx - 1];
            focusEditorTarget({ type: "block", blockId: prevBlock.id, caret: prevBlock.text.length });
          } else {
            focusEditorTarget({ type: "header" });
          }
        }
        return;
      }
      if (e.key === "ArrowDown" && !e.shiftKey && !e.altKey) {
        const afterCaret = input.value.slice(input.selectionEnd);
        if (!afterCaret.includes("\n") && curIdx < state.reportBlocks.length - 1) {
          e.preventDefault();
          const nextBlock = state.reportBlocks[curIdx + 1];
          focusEditorTarget({ type: "block", blockId: nextBlock.id, caret: 0 });
        }
      }
    });

    inputWrap.appendChild(input);
    blockRow.appendChild(inputWrap);
    blockEl.appendChild(blockRow);

    // 拖曳排序事件（支援單選與多選群組拖曳）
    blockEl.addEventListener("dragstart", (e) => {
      if (!blockEl.draggable) {
        e.preventDefault();
        return;
      }
      if (state.selectedBlockIds.has(block.id) && state.selectedBlockIds.size > 1) {
        state.draggingBlockIds = state.reportBlocks
          .filter((b) => state.selectedBlockIds.has(b.id))
          .map((b) => b.id);
      } else {
        clearBlockSelection();
        state.draggingBlockIds = [block.id];
      }
      state.draggingBlockIds.forEach((id) => {
        const el = dom.reportEditor.querySelector(`.report-block[data-block-id="${CSS.escape(id)}"]`);
        if (el) el.classList.add("is-dragging");
      });
      closeReportAutocomplete();
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", state.draggingBlockIds.join(","));
      }
    });

    blockEl.addEventListener("dragover", (e) => {
      if (state.draggingBlockIds.length === 0 || state.draggingBlockIds.includes(block.id)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "move";
      }
      clearBlockDropIndicators();
      const rect = blockEl.getBoundingClientRect();
      const isAfter = e.clientY > rect.top + rect.height / 2;
      blockEl.classList.add(isAfter ? "drop-after" : "drop-before");
    });

    blockEl.addEventListener("dragleave", (e) => {
      if (!blockEl.contains(e.relatedTarget)) {
        blockEl.classList.remove("drop-before", "drop-after");
      }
    });

    blockEl.addEventListener("drop", (e) => {
      e.preventDefault();
      const draggedIds =
        state.draggingBlockIds.length > 0
          ? [...state.draggingBlockIds]
          : (e.dataTransfer ? e.dataTransfer.getData("text/plain").split(",").filter(Boolean) : []);
      if (draggedIds.length === 0 || draggedIds.includes(block.id)) {
        clearBlockDropIndicators();
        return;
      }

      const draggedSet = new Set(draggedIds);
      const movedBlocks = state.reportBlocks.filter((b) => draggedSet.has(b.id));
      if (movedBlocks.length === 0) {
        clearBlockDropIndicators();
        return;
      }

      const remaining = state.reportBlocks.filter((b) => !draggedSet.has(b.id));
      const targetIdx = remaining.findIndex((b) => b.id === block.id);
      if (targetIdx === -1) {
        clearBlockDropIndicators();
        return;
      }

      const rect = blockEl.getBoundingClientRect();
      const isAfter = e.clientY > rect.top + rect.height / 2;
      const insertAt = isAfter ? targetIdx + 1 : targetIdx;

      const nextBlocks = [...remaining];
      nextBlocks.splice(insertAt, 0, ...movedBlocks);

      const orderChanged = nextBlocks.some((b, i) => b.id !== state.reportBlocks[i].id);
      if (orderChanged) {
        pushUndoSnapshot(movedBlocks.length > 1 ? `移動 ${movedBlocks.length} 項列點` : "調整列點順序");
        state.reportBlocks = nextBlocks;
        syncSelectedOrderFromBlocks();
        reflowNumberedBlocksIfNeeded();
        renderReportEditor();
      }

      state.draggingBlockIds = [];
      clearBlockDropIndicators();
    });

    blockEl.addEventListener("dragend", () => {
      state.draggingBlockIds = [];
      blockEl.draggable = false;
      if (dom.reportEditor) {
        dom.reportEditor.querySelectorAll(".report-block.is-dragging").forEach((el) => {
          el.classList.remove("is-dragging");
        });
      }
      clearBlockDropIndicators();
    });

      return blockEl;
  };

  if (structured) {
    const headingEl = document.createElement("div");
    headingEl.className = "structured-findings-heading";
    headingEl.textContent = structuredCfg.findingsHeading;
    dom.reportEditor.appendChild(headingEl);

    const organsList = document.createElement("div");
    organsList.className = "structured-organs-list";
    const colonCol = computeStructuredColonCol(state.categories);
    const validCatIds = new Set(state.categories.map((c) => c.id));
    const lastCatId = state.categories.length > 0 ? state.categories[state.categories.length - 1].id : null;
    const blocksByCat = new Map();
    state.categories.forEach((c) => blocksByCat.set(c.id, []));

    state.reportBlocks.forEach((block, globalIdx) => {
      const targetCatId =
        block.categoryId && validCatIds.has(block.categoryId)
          ? block.categoryId
          : findCategoryIdForPhrase(block.phraseId) || lastCatId;
      if (targetCatId && blocksByCat.has(targetCatId)) {
        block.categoryId = targetCatId;
        blocksByCat.get(targetCatId).push({ block, globalIdx });
      }
    });

    state.categories.forEach((cat, idx) => {
      const organEntries = blocksByCat.get(cat.id) || [];
      const hasFindings = organEntries.length > 0;

      const groupEl = document.createElement("div");
      groupEl.className = `structured-organ-group${hasFindings ? " is-abnormal" : ""}`;
      groupEl.dataset.categoryId = cat.id;

      const rowEl = document.createElement("div");
      rowEl.className = "structured-organ-row";

      const labelEl = document.createElement("span");
      labelEl.className = "structured-organ-label";
      labelEl.textContent = formatOrganHeaderLine(idx, cat.title, colonCol);
      labelEl.title = `點擊左側聚焦「${cat.title}」`;
      labelEl.addEventListener("click", () => {
        state.activeFilter = state.activeFilter === cat.id ? "all" : cat.id;
        renderCategories();
      });
      rowEl.appendChild(labelEl);

      if (!hasFindings) {
        const normalValEl = document.createElement("span");
        normalValEl.className = "structured-organ-normal-val";
        normalValEl.textContent = ` ${(cat.normalText && cat.normalText.trim()) || structuredCfg.defaultNormalText}`;
        normalValEl.title = "點擊直接在此器官新增自訂發現";
        normalValEl.addEventListener("click", () => addCustomFindingToOrgan(cat.id));
        rowEl.appendChild(normalValEl);
      }

      const actionsEl = document.createElement("div");
      actionsEl.className = "structured-organ-actions";

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "structured-organ-mini-btn";
      addBtn.textContent = "+ 新增";
      addBtn.title = `在「${cat.title}」新增一筆自訂發現`;
      addBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        addCustomFindingToOrgan(cat.id);
      });
      actionsEl.appendChild(addBtn);

      if (hasFindings) {
        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "structured-organ-mini-btn reset-btn";
        resetBtn.textContent = "↺ 正常";
        resetBtn.title = `將「${cat.title}」重設為 ${structuredCfg.defaultNormalText}`;
        resetBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          resetOrganToNormal(cat.id);
        });
        actionsEl.appendChild(resetBtn);
      }

      rowEl.appendChild(actionsEl);
      groupEl.appendChild(rowEl);

      if (hasFindings) {
        const organBlocksWrap = document.createElement("div");
        organBlocksWrap.className = "structured-organ-blocks";
        organEntries.forEach(({ block, globalIdx }) => {
          organBlocksWrap.appendChild(buildBlockElement(block, globalIdx, structuredCfg.itemBullet.trimStart()));
        });
        groupEl.appendChild(organBlocksWrap);
      }

      organsList.appendChild(groupEl);
    });

    dom.reportEditor.appendChild(organsList);
  } else {
    const blocksList = document.createElement("div");
    blocksList.className = "report-blocks-list";
    state.reportBlocks.forEach((block, idx) => {
      blocksList.appendChild(buildBlockElement(block, idx));
    });
    dom.reportEditor.appendChild(blocksList);
  }

  // 自動調整所有 textarea 高度並保留原本捲動位置
  autoResizeTextarea(headerInput);
  dom.reportEditor.querySelectorAll(".report-block-input").forEach((ta) => autoResizeTextarea(ta));
  dom.reportEditor.scrollTop = prevScrollTop;
  dom.reportEditor.scrollLeft = prevScrollLeft;
  updateBlockSelectionUI();
  syncAutoImpressionFromFindings(false);
  scheduleLiveReportSync(false);

  if (focusTarget) {
    requestAnimationFrame(() => {
      focusEditorTarget(focusTarget);
      if (focusTarget.preventScroll && dom.reportEditor) {
        dom.reportEditor.scrollTop = prevScrollTop;
        dom.reportEditor.scrollLeft = prevScrollLeft;
      }
    });
  }
}

function updateReportOutput(preserveExistingFields = true) {
  updateConfigSummary();
  state.reportHeaderText = buildReportHeaderText();
  state.reportBlocks = buildReportBlocksFromSelection(preserveExistingFields);
  state.selectedBlockIds.clear();
  state.lastSelectedBlockId = null;
  state.isManuallyEdited = false;
  dom.manualEditBanner.hidden = true;
  renderReportEditor();
}

// 報告區手動輸入候選片語 (Autocomplete)
function closeReportAutocomplete() {
  if (!dom.reportAutocomplete) return;
  dom.reportAutocomplete.hidden = true;
  dom.reportAutocomplete.innerHTML = "";
  state.reportAc.items = [];
  state.reportAc.activeIndex = 0;
  state.reportAc.blockId = null;
  state.reportAc.inputEl = null;
}

function getBlockAutocompleteQuery(inputEl) {
  if (!inputEl) return null;
  if (inputEl.selectionStart !== inputEl.selectionEnd) return null;
  const caret = inputEl.selectionStart;
  const value = inputEl.value;
  if (value.slice(caret).trim().length > 0) return null;
  const trimmed = value.trim();
  if (trimmed.length < 2) return null;
  return trimmed;
}

function findReportAutocompleteCandidates(query) {
  const tokens = getSearchTokens(query);
  if (tokens.length === 0) return [];
  const lowerQuery = query.toLowerCase();
  const firstTok = tokens[0];

  const matches = [];
  state.categories.forEach((cat) => {
    cat.phrases.forEach((phrase) => {
      if (!matchesSearchTokens(phrase, cat.title, tokens)) return;
      // 若已完整輸入該片語，不再重複提示
      if (phrase.en.toLowerCase() === lowerQuery) return;
      const lowerPhrase = phrase.en.toLowerCase();
      const lowerTitle = String(phrase.title || "").toLowerCase();
      const startsWith = lowerTitle.startsWith(firstTok) || lowerPhrase.startsWith(firstTok) ? 0 : 1;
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

function updateReportAutocomplete(blockId, inputEl) {
  if (!dom.reportAutocomplete || !inputEl || document.activeElement !== inputEl) {
    closeReportAutocomplete();
    return;
  }

  const query = getBlockAutocompleteQuery(inputEl);
  if (!query) {
    closeReportAutocomplete();
    return;
  }

  const candidates = findReportAutocompleteCandidates(query);
  if (candidates.length === 0) {
    closeReportAutocomplete();
    return;
  }

  const tokens = getSearchTokens(query);
  state.reportAc = {
    items: candidates,
    activeIndex: 0,
    blockId,
    inputEl,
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
    const acTitle = String(item.phrase.title || "").trim();
    if (acTitle) {
      const acTitleEl = document.createElement("span");
      acTitleEl.className = "report-ac-title";
      appendHighlightedText(acTitleEl, acTitle, tokens);
      const acSentenceEl = document.createElement("span");
      acSentenceEl.className = "report-ac-sentence";
      appendHighlightedText(acSentenceEl, item.phrase.en, tokens);
      textEl.appendChild(acTitleEl);
      textEl.appendChild(acSentenceEl);
    } else {
      appendHighlightedText(textEl, item.phrase.en, tokens);
    }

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

  // 依目前編輯區塊的垂直位置定位候選清單
  const editorRect = dom.reportEditor.getBoundingClientRect();
  const inputRect = inputEl.getBoundingClientRect();
  const topOffset = inputRect.bottom - editorRect.top + 6;
  const clampedTop = Math.max(28, Math.min(topOffset, dom.reportEditor.offsetHeight + 4));
  dom.reportAutocomplete.style.top = `${clampedTop}px`;
}

function applyReportAutocompleteItem(index) {
  const item = state.reportAc.items[index];
  if (!item) return;

  const { blockId } = state.reportAc;
  const idx = state.reportBlocks.findIndex((b) => b.id === blockId);
  if (idx === -1) {
    closeReportAutocomplete();
    return;
  }

  pushUndoSnapshot("插入候選片語");

  const targetBlock = state.reportBlocks[idx];
  const prevPhraseId = targetBlock.phraseId;
  if (prevPhraseId && prevPhraseId !== item.phrase.id && state.checkedIds.has(prevPhraseId)) {
    const stillUsedElsewhere = state.reportBlocks.some((b, i) => i !== idx && b.phraseId === prevPhraseId);
    if (!stillUsedElsewhere) {
      removeCheckedId(prevPhraseId);
    }
  }

  // 智慧互斥：從編輯區插入同分類異常／正常片語時，自動移除同分類相反類型的列點與左側勾選
  if (
    dom.smartExcludeToggle &&
    dom.smartExcludeToggle.checked &&
    (item.phrase.type === "normal" || item.phrase.type === "abnormal")
  ) {
    const category = state.categories.find((c) => c.id === item.categoryId);
    if (category) {
      const oppositeType = item.phrase.type === "abnormal" ? "normal" : "abnormal";
      const oppositeIds = new Set(
        category.phrases.filter((other) => other.type === oppositeType).map((other) => other.id)
      );
      if (oppositeIds.size > 0) {
        oppositeIds.forEach((opId) => removeCheckedId(opId));
        state.reportBlocks = state.reportBlocks.filter(
          (b) => b.id === blockId || !b.phraseId || !oppositeIds.has(b.phraseId)
        );
      }
    }
  }

  const nextIdx = state.reportBlocks.findIndex((b) => b.id === blockId);
  if (nextIdx === -1) {
    closeReportAutocomplete();
    renderCategories();
    renderReportEditor();
    return;
  }

  const maxWidth = getLineWrapWidth();
  const prefixWidth = getDisplayWidth(getBulletPrefix(nextIdx));
  const bodyMaxWidth = maxWidth > 0 ? Math.max(10, maxWidth - prefixWidth) : 0;
  const parsed = parsePhraseTemplate(item.phrase.en);
  const wrappedBody = wrapBodyLines(parsed.resolvedText, bodyMaxWidth);

  state.reportBlocks[nextIdx].phraseId = item.phrase.id;
  state.reportBlocks[nextIdx].text = wrappedBody;
  state.reportBlocks[nextIdx].textEditedManually = false;
  state.reportBlocks[nextIdx].templateSegments = parsed.templateSegments;
  state.reportBlocks[nextIdx].fields = parsed.fields;

  addCheckedId(item.phrase.id);
  syncSelectedOrderFromBlocks();
  reflowNumberedBlocksIfNeeded();
  markReportManuallyEdited();
  closeReportAutocomplete();
  renderCategories();
  renderReportEditor({ type: "block", blockId, caret: wrappedBody.length });
}

async function writeTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.style.position = "fixed";
      temp.style.top = "-9999px";
      temp.style.left = "-9999px";
      document.body.appendChild(temp);
      temp.focus();
      temp.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(temp);
      return Boolean(copied);
    } catch {
      return false;
    }
  }
}

async function copyReportToClipboard() {
  const text = getReportOutputText();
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

function renderPicklistModalRows() {
  if (!dom.picklistModalBody) return;
  dom.picklistModalBody.innerHTML = "";

  state.picklistDraftGroups.forEach((grp, idx) => {
    const row = document.createElement("div");
    row.className = "picklist-group-row";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = grp.name;
    nameInput.placeholder = "名稱 (如 lobe)";
    nameInput.setAttribute("aria-label", "變數群組名稱");
    nameInput.addEventListener("input", () => {
      grp.name = nameInput.value;
    });

    const optsInput = document.createElement("input");
    optsInput.type = "text";
    optsInput.value = grp.optionsText;
    optsInput.placeholder = "選項以 | 分隔（例如 RUL | RML | RLL）";
    optsInput.setAttribute("aria-label", "變數群組選項");
    optsInput.addEventListener("input", () => {
      grp.optionsText = optsInput.value;
    });

    const multiLabel = document.createElement("label");
    multiLabel.className = "picklist-multi-check";
    multiLabel.title = "勾選後可在報告中同時選擇多個選項";
    const multiCheck = document.createElement("input");
    multiCheck.type = "checkbox";
    multiCheck.checked = Boolean(grp.multi);
    multiCheck.addEventListener("change", () => {
      grp.multi = multiCheck.checked;
    });
    const multiText = document.createElement("span");
    multiText.textContent = "複選";
    multiLabel.appendChild(multiCheck);
    multiLabel.appendChild(multiText);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "picklist-delete-btn";
    delBtn.textContent = "×";
    delBtn.title = "刪除此群組";
    delBtn.setAttribute("aria-label", `刪除群組 ${grp.name}`);
    delBtn.addEventListener("click", () => {
      state.picklistDraftGroups.splice(idx, 1);
      renderPicklistModalRows();
    });

    row.appendChild(nameInput);
    row.appendChild(optsInput);
    row.appendChild(multiLabel);
    row.appendChild(delBtn);
    dom.picklistModalBody.appendChild(row);
  });
}

function openPicklistModal() {
  if (!dom.picklistModal) return;
  closeSettingsPanel();
  closeContextMenu();
  closeFieldPopover();
  state.picklistDraftGroups = state.picklistGroups.map((g) => ({
    id: g.id,
    name: g.name,
    optionsText: g.options.join(" | "),
    multi: Boolean(g.multi),
  }));
  renderPicklistModalRows();
  dom.picklistModal.hidden = false;
}

function closePicklistModal() {
  if (!dom.picklistModal) return;
  dom.picklistModal.hidden = true;
}

function savePicklistModal() {
  const seenNames = new Set();
  const nextGroups = [];

  for (let i = 0; i < state.picklistDraftGroups.length; i += 1) {
    const raw = state.picklistDraftGroups[i];
    const name = String(raw.name || "")
      .trim()
      .replace(/[{}|\s]+/g, "");
    const options = String(raw.optionsText || "")
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!name && options.length === 0) continue;
    if (!name) {
      showToast(`第 ${i + 1} 列群組名稱不可為空`);
      return;
    }
    if (options.length === 0) {
      showToast(`群組「${name}」至少需要一個選項`);
      return;
    }
    const lower = name.toLowerCase();
    if (seenNames.has(lower)) {
      showToast(`群組名稱「${name}」重複`);
      return;
    }
    seenNames.add(lower);
    nextGroups.push({
      id: raw.id || `grp_${Date.now()}_${i}`,
      name,
      options,
      multi: Boolean(raw.multi),
    });
  }

  state.picklistGroups = nextGroups;
  savePicklistGroups();
  closePicklistModal();
  renderCategories();
  if (!state.isManuallyEdited) {
    updateReportOutput(true);
  }
  showToast("✓ 已儲存快捷變數群組設定");
}

function resetPicklistGroupsToDefault() {
  state.picklistDraftGroups = DEFAULT_PICKLIST_GROUPS.map((g) => ({
    id: g.id,
    name: g.name,
    optionsText: g.options.join(" | "),
    multi: Boolean(g.multi),
  }));
  renderPicklistModalRows();
  showToast("已載入預設群組（請按儲存套用）");
}

// ============================================================================
// GitHub Gist 雲端同步與離線 JSON 備份
// ============================================================================
function formatSyncTimestamp(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function loadCloudSyncConfig() {
  try {
    state.cloudSync.token = localStorage.getItem(STORAGE_KEY_GIST_TOKEN) || "";
    state.cloudSync.gistId = localStorage.getItem(STORAGE_KEY_GIST_ID) || "";
    const autoRaw = localStorage.getItem(STORAGE_KEY_GIST_AUTO_SYNC);
    state.cloudSync.autoSync = autoRaw === null ? true : autoRaw === "true";
    state.cloudSync.lastSyncAt = localStorage.getItem(STORAGE_KEY_GIST_LAST_SYNC) || "";
    state.cloudSync.status = state.cloudSync.token && state.cloudSync.gistId ? "connected" : "disconnected";
  } catch (err) {
    console.warn("讀取雲端同步設定失敗:", err);
  }
  updateCloudSyncUI();
}

function updateCloudSyncUI() {
  const { token, gistId, autoSync, lastSyncAt, status, message } = state.cloudSync;
  const isConnected = Boolean(token && gistId);

  if (dom.settingsSyncBadge) {
    dom.settingsSyncBadge.hidden = !isConnected;
    if (isConnected) {
      dom.settingsSyncBadge.textContent = status === "syncing" ? "同步中" : status === "error" ? "同步異常" : "已連線";
    }
  }

  if (dom.cloudSyncStatusBox && dom.cloudSyncStatusText) {
    dom.cloudSyncStatusBox.classList.remove("is-connected", "is-syncing", "is-error");
    if (status === "syncing") {
      dom.cloudSyncStatusBox.classList.add("is-syncing");
      dom.cloudSyncStatusText.textContent = message || "正在與 GitHub Gist 同步...";
    } else if (status === "error") {
      dom.cloudSyncStatusBox.classList.add("is-error");
      dom.cloudSyncStatusText.textContent = message || "同步失敗";
    } else if (isConnected) {
      dom.cloudSyncStatusBox.classList.add("is-connected");
      const ts = formatSyncTimestamp(lastSyncAt);
      dom.cloudSyncStatusText.textContent = ts ? `已連線雲端 Gist（上次同步 ${ts}）` : "已連線雲端 Gist";
    } else {
      dom.cloudSyncStatusText.textContent = "尚未連線雲端";
    }
  }

  if (dom.cloudGistLink) {
    if (isConnected) {
      dom.cloudGistLink.href = `https://gist.github.com/${encodeURIComponent(gistId)}`;
      dom.cloudGistLink.hidden = false;
    } else {
      dom.cloudGistLink.hidden = true;
    }
  }

  if (dom.connectCloudSyncBtn) dom.connectCloudSyncBtn.hidden = isConnected;
  if (dom.pushCloudSyncBtn) dom.pushCloudSyncBtn.hidden = !isConnected;
  if (dom.pullCloudSyncBtn) dom.pullCloudSyncBtn.hidden = !isConnected;
  if (dom.disconnectCloudSyncBtn) dom.disconnectCloudSyncBtn.hidden = !isConnected;
  if (dom.gistAutoSyncCheck) dom.gistAutoSyncCheck.checked = Boolean(autoSync);
}

function buildCloudSettingsPayload() {
  const splitRaw = dom.workspace ? parseFloat(dom.workspace.style.getPropertyValue("--left-pane-ratio")) : DEFAULT_SPLIT_RATIO;
  const cxrExam = state.exams.find((e) => e.id === "cxr") || state.exams[0];
  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    activeExamId: state.activeExamId,
    exams: cloneExams(state.exams),
    categories: cxrExam ? cloneCategories(cxrExam.categories) : cloneCategories(state.categories),
    picklistGroups: clonePicklistGroups(state.picklistGroups),
    preferences: {
      theme: document.documentElement.getAttribute("data-theme") || "dark",
      headerHidden: document.body.classList.contains("header-hidden"),
      splitRatio: Number.isFinite(splitRaw) ? Number(splitRaw.toFixed(2)) : DEFAULT_SPLIT_RATIO,
      usePhraseTitle: dom.usePhraseTitleToggle ? Boolean(dom.usePhraseTitleToggle.checked) : true,
      lineWrapWidth: getLineWrapWidth(),
      bulletStyle: dom.bulletStyleSelect ? dom.bulletStyleSelect.value : "- ",
      smartExclude: dom.smartExcludeToggle ? Boolean(dom.smartExcludeToggle.checked) : true,
      reportSyncMode: state.reportSyncMode,
    },
  };
}

function applyCloudSettingsPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("設定檔格式無效");
  }

  state.cloudSync.suppressAutoSync = true;
  try {
    if (Array.isArray(payload.exams) && payload.exams.length > 0) {
      state.exams = cloneExams(payload.exams);
      localStorage.setItem(STORAGE_KEY_EXAMS, JSON.stringify(state.exams));
      if (typeof payload.activeExamId === "string" && state.exams.some((e) => e.id === payload.activeExamId)) {
        state.activeExamId = payload.activeExamId;
        localStorage.setItem(STORAGE_KEY_ACTIVE_EXAM, state.activeExamId);
      } else {
        state.activeExamId = state.exams[0].id;
      }
      const cxrExam = state.exams.find((e) => e.id === "cxr");
      if (cxrExam) {
        localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(cxrExam.categories));
      }
    } else if (Array.isArray(payload.categories) && payload.categories.length > 0) {
      // 向下相容舊版 v1 備份（僅含 CXR categories）
      const cxrExam = state.exams.find((e) => e.id === "cxr");
      if (cxrExam) {
        cxrExam.categories = cloneCategories(payload.categories);
      } else {
        state.exams = cloneDefaultExams();
        if (state.exams[0]) state.exams[0].categories = cloneCategories(payload.categories);
      }
      localStorage.setItem(STORAGE_KEY_EXAMS, JSON.stringify(state.exams));
      localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(cloneCategories(payload.categories)));
    }

    if (Array.isArray(payload.picklistGroups) && payload.picklistGroups.length > 0) {
      const cleaned = clonePicklistGroups(payload.picklistGroups).filter((g) => g.name && g.options.length > 0);
      if (cleaned.length > 0) {
        state.picklistGroups = cleaned;
        localStorage.setItem(STORAGE_KEY_PICKLIST_GROUPS, JSON.stringify(state.picklistGroups));
      }
    }

    const prefs = payload.preferences || {};
    if (prefs.theme === "dark" || prefs.theme === "light") {
      setTheme(prefs.theme);
    }
    if (typeof prefs.headerHidden === "boolean") {
      setHeaderHidden(prefs.headerHidden);
    }
    if (typeof prefs.splitRatio === "number" && Number.isFinite(prefs.splitRatio)) {
      setSplitRatio(prefs.splitRatio, true);
    }
    if (typeof prefs.usePhraseTitle === "boolean" && dom.usePhraseTitleToggle) {
      dom.usePhraseTitleToggle.checked = prefs.usePhraseTitle;
      localStorage.setItem(STORAGE_KEY_USE_PHRASE_TITLE, String(prefs.usePhraseTitle));
    }
    if (typeof prefs.lineWrapWidth === "number" && dom.lineWrapWidthInput) {
      const w = clampLineWrapWidth(prefs.lineWrapWidth);
      dom.lineWrapWidthInput.value = String(w);
      localStorage.setItem(STORAGE_KEY_LINE_WRAP_WIDTH, String(w));
      applyLineWrapGuideUI(w);
    }
    if (typeof prefs.bulletStyle === "string" && dom.bulletStyleSelect) {
      const hasOpt = Array.from(dom.bulletStyleSelect.options).some((o) => o.value === prefs.bulletStyle);
      if (hasOpt) {
        dom.bulletStyleSelect.value = prefs.bulletStyle;
        state.lastBulletStyle = prefs.bulletStyle;
        localStorage.setItem(STORAGE_KEY_BULLET_STYLE, prefs.bulletStyle);
      }
    }
    if (typeof prefs.smartExclude === "boolean" && dom.smartExcludeToggle) {
      dom.smartExcludeToggle.checked = prefs.smartExclude;
      localStorage.setItem(STORAGE_KEY_SMART_EXCLUDE, String(prefs.smartExclude));
    }
    if (prefs.reportSyncMode === "send" || prefs.reportSyncMode === "live") {
      applyReportSyncMode(prefs.reportSyncMode, false);
      localStorage.setItem(STORAGE_KEY_REPORT_SYNC_MODE, prefs.reportSyncMode);
    }

    if (payload.updatedAt) {
      localStorage.setItem(STORAGE_KEY_LOCAL_UPDATED_AT, String(payload.updatedAt));
    }
  } finally {
    state.cloudSync.suppressAutoSync = false;
  }

  // 重新整理畫面（保留目前有效勾選，若完全無效則套用正常範本）
  syncActiveExamUI();
  renderExamTabs();
  const validPhraseIds = new Set();
  state.categories.forEach((c) => c.phrases.forEach((p) => validPhraseIds.add(p.id)));
  state.selectedOrder = state.selectedOrder.filter((id) => validPhraseIds.has(id));
  state.checkedIds = new Set(state.selectedOrder);
  if (state.selectedOrder.length === 0) {
    applyNormalPreset(false);
  }
  renderCategories();
  updateReportOutput(false);
}

function notifyLocalDataChanged() {
  if (state.cloudSync.suppressAutoSync) return;
  try {
    localStorage.setItem(STORAGE_KEY_LOCAL_UPDATED_AT, new Date().toISOString());
  } catch {
    // ignore storage quota errors
  }

  if (!state.cloudSync.token || !state.cloudSync.gistId || !state.cloudSync.autoSync) {
    return;
  }

  if (state.cloudSync.timer) {
    clearTimeout(state.cloudSync.timer);
  }
  state.cloudSync.timer = setTimeout(() => {
    state.cloudSync.timer = null;
    pushSettingsToGist({ silent: true });
  }, 1200);
}

async function githubGistRequest(path, { method = "GET", token, body = null } = {}) {
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
  };
  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }
  const resp = await fetch(`https://api.github.com${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const errJson = await resp.json();
      if (errJson && errJson.message) detail = errJson.message;
    } catch {
      // ignore
    }
    if (resp.status === 401) {
      throw new Error("Token 無效或已過期，請重新確認");
    }
    if (resp.status === 403) {
      throw new Error("權限不足，請確認 Token 已勾選 gist 權限");
    }
    if (resp.status === 404) {
      throw new Error("找不到指定的 Gist（請確認 Gist ID 或留空自動建立）");
    }
    throw new Error(detail);
  }
  return resp.json();
}

async function readGistPayloadContent(gistObj) {
  const fileObj = gistObj && gistObj.files ? gistObj.files[GIST_SETTINGS_FILENAME] : null;
  if (!fileObj) return null;
  let rawText = fileObj.content || "";
  if (fileObj.truncated && fileObj.raw_url) {
    const rawResp = await fetch(fileObj.raw_url);
    if (rawResp.ok) {
      rawText = await rawResp.text();
    }
  }
  if (!rawText.trim()) return null;
  return JSON.parse(rawText);
}

async function findExistingSettingsGist(token) {
  const list = await githubGistRequest("/gists?per_page=100", { token });
  if (!Array.isArray(list)) return null;
  return list.find((g) => g && g.files && Object.prototype.hasOwnProperty.call(g.files, GIST_SETTINGS_FILENAME)) || null;
}

function persistCloudSyncCredentials(token, gistId, lastSyncAt = new Date().toISOString()) {
  state.cloudSync.token = token;
  state.cloudSync.gistId = gistId;
  state.cloudSync.lastSyncAt = lastSyncAt;
  state.cloudSync.status = "connected";
  state.cloudSync.message = "";
  try {
    localStorage.setItem(STORAGE_KEY_GIST_TOKEN, token);
    localStorage.setItem(STORAGE_KEY_GIST_ID, gistId);
    localStorage.setItem(STORAGE_KEY_GIST_LAST_SYNC, lastSyncAt);
  } catch (err) {
    console.warn("儲存雲端連線資訊失敗:", err);
  }
  if (dom.gistIdInput) {
    dom.gistIdInput.value = gistId;
  }
  updateCloudSyncUI();
}

async function connectAndSyncGist() {
  const token = dom.gistTokenInput ? dom.gistTokenInput.value.trim() : "";
  const inputGistId = dom.gistIdInput ? dom.gistIdInput.value.trim() : "";
  if (!token) {
    showToast("請先貼上 GitHub Personal Access Token");
    return;
  }

  state.cloudSync.status = "syncing";
  state.cloudSync.message = "正在驗證 Token 並尋找雲端設定檔...";
  updateCloudSyncUI();

  try {
    let targetGist = null;
    if (inputGistId) {
      targetGist = await githubGistRequest(`/gists/${encodeURIComponent(inputGistId)}`, { token });
    } else {
      const found = await findExistingSettingsGist(token);
      if (found && found.id) {
        targetGist = await githubGistRequest(`/gists/${encodeURIComponent(found.id)}`, { token });
      }
    }

    if (targetGist && targetGist.id) {
      const cloudPayload = await readGistPayloadContent(targetGist);
      if (cloudPayload) {
        applyCloudSettingsPayload(cloudPayload);
        persistCloudSyncCredentials(token, targetGist.id);
        showToast("☁ 已連線並從雲端 Gist 載入全部模板與設定！");
      } else {
        // Gist 存在但尚未有設定檔，立即上傳
        const payload = buildCloudSettingsPayload();
        await githubGistRequest(`/gists/${encodeURIComponent(targetGist.id)}`, {
          method: "PATCH",
          token,
          body: {
            description: GIST_SETTINGS_DESCRIPTION,
            files: {
              [GIST_SETTINGS_FILENAME]: { content: JSON.stringify(payload, null, 2) },
            },
          },
        });
        persistCloudSyncCredentials(token, targetGist.id, payload.updatedAt);
        showToast("☁ 已連線並將本機模板與設定上傳至雲端！");
      }
      return;
    }

    // 尚未建立過設定 Gist -> 自動建立私密 Gist
    state.cloudSync.message = "正在建立個人私密 Gist...";
    updateCloudSyncUI();
    const payload = buildCloudSettingsPayload();
    const created = await githubGistRequest("/gists", {
      method: "POST",
      token,
      body: {
        description: GIST_SETTINGS_DESCRIPTION,
        public: false,
        files: {
          [GIST_SETTINGS_FILENAME]: { content: JSON.stringify(payload, null, 2) },
        },
      },
    });

    persistCloudSyncCredentials(token, created.id, payload.updatedAt);
    showToast("☁ 已建立私密雲端 Gist 並完成初次同步！");
  } catch (err) {
    state.cloudSync.status = "error";
    state.cloudSync.message = `連線失敗：${err.message}`;
    updateCloudSyncUI();
    showToast(`雲端連線失敗：${err.message}`);
  }
}

async function pushSettingsToGist({ silent = false } = {}) {
  const { token, gistId } = state.cloudSync;
  if (!token || !gistId || state.cloudSync.inFlight) return;

  state.cloudSync.inFlight = true;
  state.cloudSync.status = "syncing";
  state.cloudSync.message = "正在上傳模板與設定至雲端...";
  updateCloudSyncUI();

  try {
    const payload = buildCloudSettingsPayload();
    await githubGistRequest(`/gists/${encodeURIComponent(gistId)}`, {
      method: "PATCH",
      token,
      body: {
        description: GIST_SETTINGS_DESCRIPTION,
        files: {
          [GIST_SETTINGS_FILENAME]: { content: JSON.stringify(payload, null, 2) },
        },
      },
    });
    localStorage.setItem(STORAGE_KEY_LOCAL_UPDATED_AT, payload.updatedAt);
    persistCloudSyncCredentials(token, gistId, payload.updatedAt);
    if (!silent) {
      showToast("☁ 已將本機模板與設定上傳至雲端！");
    }
  } catch (err) {
    state.cloudSync.status = "error";
    state.cloudSync.message = `上傳失敗：${err.message}`;
    updateCloudSyncUI();
    if (!silent) {
      showToast(`上傳雲端失敗：${err.message}`);
    }
  } finally {
    state.cloudSync.inFlight = false;
  }
}

async function pullSettingsFromGist({ silent = false, onlyIfNewer = false } = {}) {
  const { token, gistId } = state.cloudSync;
  if (!token || !gistId || state.cloudSync.inFlight) return;

  state.cloudSync.inFlight = true;
  if (!silent) {
    state.cloudSync.status = "syncing";
    state.cloudSync.message = "正在從雲端 Gist 下載設定...";
    updateCloudSyncUI();
  }

  try {
    const gistObj = await githubGistRequest(`/gists/${encodeURIComponent(gistId)}`, { token });
    const cloudPayload = await readGistPayloadContent(gistObj);
    if (!cloudPayload) {
      throw new Error("雲端 Gist 內找不到設定檔內容");
    }

    if (onlyIfNewer) {
      const localTs = Date.parse(localStorage.getItem(STORAGE_KEY_LOCAL_UPDATED_AT) || "");
      const cloudTs = Date.parse(cloudPayload.updatedAt || "");
      if (Number.isFinite(localTs) && Number.isFinite(cloudTs) && cloudTs <= localTs) {
        persistCloudSyncCredentials(token, gistId, state.cloudSync.lastSyncAt || new Date().toISOString());
        return;
      }
    }

    applyCloudSettingsPayload(cloudPayload);
    persistCloudSyncCredentials(token, gistId);
    showToast(onlyIfNewer ? "☁ 已自動同步最新雲端模板與設定" : "☁ 已從雲端載入全部模板與設定！");
  } catch (err) {
    state.cloudSync.status = "error";
    state.cloudSync.message = `下載失敗：${err.message}`;
    updateCloudSyncUI();
    if (!silent) {
      showToast(`從雲端載入失敗：${err.message}`);
    }
  } finally {
    state.cloudSync.inFlight = false;
  }
}

function checkCloudSyncOnStartup() {
  if (state.cloudSync.token && state.cloudSync.gistId && state.cloudSync.autoSync) {
    pullSettingsFromGist({ silent: true, onlyIfNewer: true });
  }
}

function disconnectCloudSync() {
  if (state.cloudSync.timer) {
    clearTimeout(state.cloudSync.timer);
    state.cloudSync.timer = null;
  }
  state.cloudSync.token = "";
  state.cloudSync.gistId = "";
  state.cloudSync.lastSyncAt = "";
  state.cloudSync.status = "disconnected";
  state.cloudSync.message = "";
  try {
    localStorage.removeItem(STORAGE_KEY_GIST_TOKEN);
    localStorage.removeItem(STORAGE_KEY_GIST_ID);
    localStorage.removeItem(STORAGE_KEY_GIST_LAST_SYNC);
  } catch {
    // ignore
  }
  if (dom.gistTokenInput) dom.gistTokenInput.value = "";
  if (dom.gistIdInput) dom.gistIdInput.value = "";
  updateCloudSyncUI();
  showToast("已中斷雲端同步並清除本機 Token");
}

function openCloudSyncModal() {
  if (!dom.cloudSyncModal) return;
  closeSettingsPanel();
  closeContextMenu();
  closeFieldPopover();
  if (dom.gistTokenInput) {
    dom.gistTokenInput.value = state.cloudSync.token || "";
    dom.gistTokenInput.type = "password";
  }
  if (dom.toggleGistTokenVisBtn) {
    dom.toggleGistTokenVisBtn.textContent = "顯示";
  }
  if (dom.gistIdInput) {
    dom.gistIdInput.value = state.cloudSync.gistId || "";
  }
  if (dom.gistAutoSyncCheck) {
    dom.gistAutoSyncCheck.checked = Boolean(state.cloudSync.autoSync);
  }
  updateCloudSyncUI();
  dom.cloudSyncModal.hidden = false;
}

function closeCloudSyncModal() {
  if (!dom.cloudSyncModal) return;
  dom.cloudSyncModal.hidden = true;
}

function exportSettingsToJsonFile() {
  const payload = buildCloudSettingsPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const a = document.createElement("a");
  a.href = url;
  a.download = `radiology-report-settings-${yyyy}-${mm}-${dd}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("✓ 已匯出設定與片語備份檔 (.json)");
}

function importSettingsFromJsonFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      pushUndoSnapshot("匯入設定備份檔");
      applyCloudSettingsPayload(parsed);
      notifyLocalDataChanged();
      closeCloudSyncModal();
      showToast("✓ 已成功匯入片語模板與設定！");
    } catch (err) {
      showToast(`匯入失敗：${err.message || "JSON 格式錯誤"}`);
    }
  };
  reader.onerror = () => {
    showToast("讀取檔案失敗");
  };
  reader.readAsText(file, "utf-8");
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
  const activeExam = state.exams && state.exams.length > 0 ? getActiveExam() : null;
  const pageTitle = activeExam ? `${activeExam.name} - ${BASE_DOC_TITLE}` : BASE_DOC_TITLE;
  document.title = tokens.length > 0 ? `${tokens.join(" ")} ${pageTitle}` : pageTitle;
}

function cancelPacsPolling() {
  if (state.pacsPollTimer) {
    clearInterval(state.pacsPollTimer);
    state.pacsPollTimer = null;
  }
  state.activePacsReqId = null;
  state.pacsPollAttempts = 0;
  updateConfigSummary();
  updateImpressionUI();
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
  const text = getReportOutputText();
  if (text.trim()) {
    await writeTextToClipboard(text);
  }
  showToast(`${reason}，已將報告複製至剪貼簿`);
}

async function sendReportViaAhk() {
  const text = getReportOutputText();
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
  // 投照 / Protocol 與 Comparison 卡片折疊控制（開始編輯報告時自動折疊）
  setConfigCollapsed(state.isConfigCollapsed);
  if (dom.configCollapseToggleBtn) {
    dom.configCollapseToggleBtn.addEventListener("click", () => {
      setConfigCollapsed(!state.isConfigCollapsed);
    });
  }
  if (dom.reportEditor) {
    dom.reportEditor.addEventListener("focusin", () => {
      if (!state.isConfigCollapsed) {
        setConfigCollapsed(true);
      }
    });
  }
  window.addEventListener("resize", resizeAllReportTextareas);

  // CT / MRI Impression 模式切換與編輯事件
  if (dom.toggleImpressionModeBtn) {
    dom.toggleImpressionModeBtn.addEventListener("click", () => {
      setImpressionMode(!state.isImpressionMode);
    });
  }
  if (dom.moveImpSelectedUpBtn) {
    dom.moveImpSelectedUpBtn.addEventListener("click", () => moveSelectedImpressionBlocksByStep(-1));
  }
  if (dom.moveImpSelectedDownBtn) {
    dom.moveImpSelectedDownBtn.addEventListener("click", () => moveSelectedImpressionBlocksByStep(1));
  }
  if (dom.deleteImpSelectedBtn) {
    dom.deleteImpSelectedBtn.addEventListener("click", deleteSelectedImpressionBlocks);
  }
  if (dom.clearImpSelectionBtn) {
    dom.clearImpSelectionBtn.addEventListener("click", clearImpressionSelection);
  }
  if (dom.wrapImpressionBtn) {
    dom.wrapImpressionBtn.addEventListener("click", () => {
      const width = getLineWrapWidth();
      if (width <= 0) {
        showToast("目前未限制行寬，請先在設定中輸入每行最大字元");
        return;
      }
      if (!hasNonEmptyImpression()) return;
      const changed = reflowImpressionBlocks(width);
      if (!changed) {
        showToast(`Impression 已符合每行 ${width} 字元對齊`);
        return;
      }
      renderImpressionEditor();
      scheduleLiveReportSync(false);
      showToast(`✓ Impression 已依每行 ${width} 字元斷行對齊`);
    });
  }
  if (dom.importAbnormalToImpressionBtn) {
    dom.importAbnormalToImpressionBtn.addEventListener("click", importAbnormalFindingsToImpression);
  }
  if (dom.clearImpressionBtn) {
    dom.clearImpressionBtn.addEventListener("click", () => {
      if (state.impressionBlocks.length === 0) return;
      state.impressionBlocks.forEach((b) => {
        if (b.sourceBlockId) {
          state.dismissedImpressionSourceIds.add(b.sourceBlockId);
        }
      });
      state.impressionBlocks = [];
      clearAllLinkedHighlights();
      updateImpressionUI();
      renderImpressionEditor();
      scheduleLiveReportSync(false);
      showToast("已清空 Impression（點「↻ 同步異常」可重新帶入）");
    });
  }

  // 新增檢查模板時的排版模式切換（顯示／隱藏器官對齊設定）
  if (dom.examLayoutModeSelect && dom.examStructuredOptionsBox) {
    dom.examLayoutModeSelect.addEventListener("change", () => {
      dom.examStructuredOptionsBox.hidden = dom.examLayoutModeSelect.value !== "structured";
    });
  }

  // 投照 / Protocol 與掃描技術變更
  dom.viewSelect.addEventListener("change", () => {
    pushUndoSnapshot("切換投照方式", { viewValue: state.lastViewValue });
    state.lastViewValue = dom.viewSelect.value;
    const activeExam = getActiveExam();
    if (isStructuredExam(activeExam) && dom.techniqueInput) {
      const nextTech = getTechniqueForViewIndex(activeExam, dom.viewSelect.selectedIndex);
      if (nextTech) {
        dom.techniqueInput.value = nextTech;
        autoResizeTextarea(dom.techniqueInput);
      }
    }
    updateReportOutput();
  });

  if (dom.techniqueInput) {
    dom.techniqueInput.addEventListener("input", () => {
      autoResizeTextarea(dom.techniqueInput);
      updateReportOutput();
    });
  }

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
    saveBulletStylePreference(dom.bulletStyleSelect.value);
    updateReportOutput();
  });

  if (dom.smartExcludeToggle) {
    dom.smartExcludeToggle.addEventListener("change", () => {
      saveSmartExcludePreference(dom.smartExcludeToggle.checked);
    });
  }

  if (dom.reportSyncModeSelect) {
    dom.reportSyncModeSelect.addEventListener("change", () => {
      applyReportSyncMode(dom.reportSyncModeSelect.value, true);
      showToast(
        state.reportSyncMode === "live"
          ? "已切換為「即時同步」模式（需啟動 live_sync_report.ahk）"
          : "已切換為「手動 Send」模式"
      );
    });
  }

  if (dom.liveSyncStatusBtn) {
    dom.liveSyncStatusBtn.addEventListener("click", () => {
      performLiveReportSync(true);
    });
  }

  if (dom.lineWrapWidthInput) {
    const handleWrapWidthChange = () => {
      const width = getLineWrapWidth();
      dom.lineWrapWidthInput.value = String(width);
      saveLineWrapWidthPreference(width);
      applyLineWrapGuideUI(width);
      if (state.isManuallyEdited) {
        if (width > 0) {
          const { changed, nextHeader, nextBlocks } = reflowReportEditorBlocks(width);
          if (changed) {
            state.reportHeaderText = nextHeader;
            state.reportBlocks = nextBlocks;
            renderReportEditor();
          }
        }
      } else {
        updateReportOutput();
      }
      if (isStructuredExam() && hasNonEmptyImpression() && width > 0) {
        if (reflowImpressionBlocks(width)) {
          if (state.isImpressionMode) renderImpressionEditor();
          scheduleLiveReportSync(false);
        }
      }
    };
    dom.lineWrapWidthInput.addEventListener("change", handleWrapWidthChange);
  }

  if (dom.wrapReportBtn) {
    dom.wrapReportBtn.addEventListener("click", () => {
      const width = getLineWrapWidth();
      if (width <= 0) {
        showToast("目前未限制行寬，請先在設定中輸入每行最大字元");
        return;
      }
      const { changed, nextHeader, nextBlocks } = reflowReportEditorBlocks(width);
      const impChanged = isStructuredExam() && hasNonEmptyImpression() ? reflowImpressionBlocks(width) : false;
      if (!changed && !impChanged) {
        showToast(`報告已符合每行 ${width} 字元對齊`);
        return;
      }
      pushUndoSnapshot("斷行對齊報告");
      if (changed) {
        state.reportHeaderText = nextHeader;
        state.reportBlocks = nextBlocks;
        renderReportEditor();
      }
      if (impChanged) {
        if (state.isImpressionMode) renderImpressionEditor();
        scheduleLiveReportSync(false);
      }
      showToast(`✓ 已依每行 ${width} 字元斷行並對齊`);
    });
  }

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
  if (dom.openCloudSyncModalBtn) {
    dom.openCloudSyncModalBtn.addEventListener("click", openCloudSyncModal);
  }
  if (dom.closeCloudSyncModalBtn) {
    dom.closeCloudSyncModalBtn.addEventListener("click", closeCloudSyncModal);
  }
  if (dom.cloudSyncModal) {
    dom.cloudSyncModal.addEventListener("click", (e) => {
      if (e.target === dom.cloudSyncModal) {
        closeCloudSyncModal();
      }
    });
  }
  if (dom.toggleGistTokenVisBtn && dom.gistTokenInput) {
    dom.toggleGistTokenVisBtn.addEventListener("click", () => {
      const isHidden = dom.gistTokenInput.type === "password";
      dom.gistTokenInput.type = isHidden ? "text" : "password";
      dom.toggleGistTokenVisBtn.textContent = isHidden ? "隱藏" : "顯示";
    });
  }
  if (dom.gistAutoSyncCheck) {
    dom.gistAutoSyncCheck.addEventListener("change", () => {
      state.cloudSync.autoSync = dom.gistAutoSyncCheck.checked;
      try {
        localStorage.setItem(STORAGE_KEY_GIST_AUTO_SYNC, String(state.cloudSync.autoSync));
      } catch {
        // ignore
      }
    });
  }
  if (dom.connectCloudSyncBtn) {
    dom.connectCloudSyncBtn.addEventListener("click", connectAndSyncGist);
  }
  if (dom.pushCloudSyncBtn) {
    dom.pushCloudSyncBtn.addEventListener("click", () => pushSettingsToGist({ silent: false }));
  }
  if (dom.pullCloudSyncBtn) {
    dom.pullCloudSyncBtn.addEventListener("click", () => pullSettingsFromGist({ silent: false, onlyIfNewer: false }));
  }
  if (dom.disconnectCloudSyncBtn) {
    dom.disconnectCloudSyncBtn.addEventListener("click", disconnectCloudSync);
  }
  if (dom.exportSettingsJsonBtn) {
    dom.exportSettingsJsonBtn.addEventListener("click", exportSettingsToJsonFile);
  }
  if (dom.importSettingsJsonBtn && dom.importSettingsFileInput) {
    dom.importSettingsJsonBtn.addEventListener("click", () => {
      dom.importSettingsFileInput.value = "";
      dom.importSettingsFileInput.click();
    });
    dom.importSettingsFileInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        importSettingsFromJsonFile(file);
      }
    });
  }
  if (dom.openPicklistModalBtn) {
    dom.openPicklistModalBtn.addEventListener("click", openPicklistModal);
  }
  if (dom.closePicklistModalBtn) {
    dom.closePicklistModalBtn.addEventListener("click", closePicklistModal);
  }
  if (dom.cancelPicklistModalBtn) {
    dom.cancelPicklistModalBtn.addEventListener("click", closePicklistModal);
  }
  if (dom.savePicklistModalBtn) {
    dom.savePicklistModalBtn.addEventListener("click", savePicklistModal);
  }
  if (dom.addPicklistGroupBtn) {
    dom.addPicklistGroupBtn.addEventListener("click", () => {
      state.picklistDraftGroups.push({
        id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: "",
        optionsText: "",
        multi: false,
      });
      renderPicklistModalRows();
      const inputs = dom.picklistModalBody.querySelectorAll(".picklist-group-row input[type='text']");
      if (inputs.length >= 2) {
        inputs[inputs.length - 2].focus();
      }
    });
  }
  if (dom.resetPicklistGroupsBtn) {
    dom.resetPicklistGroupsBtn.addEventListener("click", resetPicklistGroupsToDefault);
  }
  // 編輯快捷變數群組彈窗不啟用「點擊背景關閉」，避免誤觸遺失編輯內容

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

  // 右側編輯區捲動時關閉候選片語浮層，點擊空白處取消多選
  if (dom.reportEditor) {
    dom.reportEditor.addEventListener("scroll", () => {
      closeReportAutocomplete();
    });
    dom.reportEditor.addEventListener("click", (e) => {
      if (e.target === dom.reportEditor) {
        clearBlockSelection();
      }
    });
  }

  if (dom.moveSelectedUpBtn) {
    dom.moveSelectedUpBtn.addEventListener("click", () => moveSelectedBlocksByStep(-1));
  }
  if (dom.moveSelectedDownBtn) {
    dom.moveSelectedDownBtn.addEventListener("click", () => moveSelectedBlocksByStep(1));
  }
  if (dom.deleteSelectedBlocksBtn) {
    dom.deleteSelectedBlocksBtn.addEventListener("click", deleteSelectedBlocks);
  }
  if (dom.clearBlockSelectionBtn) {
    dom.clearBlockSelectionBtn.addEventListener("click", clearBlockSelection);
  }

  dom.resyncBtn.addEventListener("click", () => {
    pushUndoSnapshot("重新同步報告");
    updateReportOutput(false);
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
      if (dom.examModal && !dom.examModal.hidden) {
        closeExamModal();
        return;
      }
      if (dom.cloudSyncModal && !dom.cloudSyncModal.hidden) {
        closeCloudSyncModal();
        return;
      }
      if (dom.picklistModal && !dom.picklistModal.hidden) {
        closePicklistModal();
        return;
      }
      if (activeFieldPopover) {
        closeFieldPopover();
        return;
      }
      if (!dom.phraseContextMenu.hidden) {
        closeContextMenu();
        return;
      }
      if (dom.settingsPanel && !dom.settingsPanel.hidden) {
        closeSettingsPanel();
        return;
      }
      if (state.selectedBlockIds.size > 0) {
        clearBlockSelection();
        return;
      }
    }
    if (!isEditableInput && state.selectedBlockIds.size > 0) {
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelectedBlocks();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowUp") {
        e.preventDefault();
        moveSelectedBlocksByStep(-1);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === "ArrowDown") {
        e.preventDefault();
        moveSelectedBlocksByStep(1);
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z") {
      const isInReportEditor = activeEl && dom.reportEditor && dom.reportEditor.contains(activeEl);
      const isTextInput =
        activeEl &&
        ((activeEl.tagName === "INPUT" &&
          !["checkbox", "radio", "button", "submit"].includes(activeEl.type)) ||
          (activeEl.tagName === "TEXTAREA" && (!isInReportEditor || state.isManuallyEdited)) ||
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

  if (dom.ctxMoveUpBtn) {
    dom.ctxMoveUpBtn.addEventListener("click", () => {
      if (!state.contextTarget) return;
      const { categoryId, phraseId } = state.contextTarget;
      closeContextMenu();
      movePhraseByStep(categoryId, phraseId, -1);
    });
  }

  if (dom.ctxMoveDownBtn) {
    dom.ctxMoveDownBtn.addEventListener("click", () => {
      if (!state.contextTarget) return;
      const { categoryId, phraseId } = state.contextTarget;
      closeContextMenu();
      movePhraseByStep(categoryId, phraseId, 1);
    });
  }

  dom.ctxDeleteBtn.addEventListener("click", () => {
    if (!state.contextTarget) return;
    const { categoryId, phraseId } = state.contextTarget;
    closeContextMenu();
    deletePhrase(categoryId, phraseId);
  });

  // 點擊外部、捲動或縮放視窗時自動關閉右鍵選單、設定面板與變數選單
  document.addEventListener("click", (e) => {
    if (
      activeFieldPopover &&
      !activeFieldPopover.el.contains(e.target) &&
      !e.target.closest(".report-block-input")
    ) {
      closeFieldPopover();
    }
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
  window.addEventListener(
    "scroll",
    () => {
      closeContextMenu();
      closeFieldPopover();
    },
    true
  );
  window.addEventListener("resize", () => {
    closeContextMenu();
    closeFieldPopover();
  });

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

  if (dom.usePhraseTitleToggle) {
    dom.usePhraseTitleToggle.addEventListener("change", () => {
      saveUsePhraseTitlePreference(dom.usePhraseTitleToggle.checked);
      renderCategories();
    });
  }

  // 頂部標題列隱藏 / 顯示切換
  if (dom.hideHeaderBtn) {
    dom.hideHeaderBtn.addEventListener("click", () => setHeaderHidden(true));
  }
  if (dom.showHeaderBtn) {
    dom.showHeaderBtn.addEventListener("click", () => setHeaderHidden(false));
  }

  // 檢查模板管理與新增分類事件
  if (dom.addExamBtn) {
    dom.addExamBtn.addEventListener("click", () => openExamModal("add"));
  }
  if (dom.editCurrentExamBtn) {
    dom.editCurrentExamBtn.addEventListener("click", () => openExamModal("edit"));
  }
  if (dom.addCategoryBtn) {
    dom.addCategoryBtn.addEventListener("click", quickAddCategory);
  }
  if (dom.closeExamModalBtn) {
    dom.closeExamModalBtn.addEventListener("click", closeExamModal);
  }
  if (dom.cancelExamModalBtn) {
    dom.cancelExamModalBtn.addEventListener("click", closeExamModal);
  }
  if (dom.saveExamModalBtn) {
    dom.saveExamModalBtn.addEventListener("click", saveExamModal);
  }
  if (dom.duplicateExamBtn) {
    dom.duplicateExamBtn.addEventListener("click", duplicateCurrentExam);
  }
  if (dom.deleteExamBtn) {
    dom.deleteExamBtn.addEventListener("click", deleteCurrentExam);
  }
  if (dom.examCloneSourceSelect) {
    dom.examCloneSourceSelect.addEventListener("change", () => {
      applyCloneSourceInExamModal(dom.examCloneSourceSelect.value);
    });
  }
  if (dom.examAddCategoryRowBtn) {
    dom.examAddCategoryRowBtn.addEventListener("click", () => {
      state.examModalDraftCategories.push({
        id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        title: "",
        shortLabel: "",
        phrases: [],
      });
      renderExamCategoriesEditor();
      const inputs = dom.examCategoriesEditorList.querySelectorAll(".exam-cat-title-input");
      if (inputs.length > 0) {
        inputs[inputs.length - 1].focus();
      }
    });
  }
  if (dom.examSyncCurrentCheckedBtn) {
    dom.examSyncCurrentCheckedBtn.addEventListener("click", () => {
      state.examModalDraftCategories.forEach((cat) => {
        (cat.phrases || []).forEach((p) => {
          p.defaultChecked = state.checkedIds.has(p.id);
        });
      });
      renderExamDefaultPhrasesEditor();
      showToast("已帶入目前畫面勾選的片語作為預設");
    });
  }
  if (dom.examClearDefaultsBtn) {
    dom.examClearDefaultsBtn.addEventListener("click", () => {
      state.examModalDraftCategories.forEach((cat) => {
        (cat.phrases || []).forEach((p) => {
          p.defaultChecked = false;
        });
      });
      renderExamDefaultPhrasesEditor();
    });
  }
  // 編輯檢查彈窗不啟用「點擊背景關閉」，避免拖曳選字或誤觸窗外導致編輯內容遺失
  // （請透過「×」、「取消」、「儲存變更」或 Esc 關閉）

  // 左右欄位寬度拖曳調整
  initWorkspaceResizer();
}

document.addEventListener("DOMContentLoaded", init);
