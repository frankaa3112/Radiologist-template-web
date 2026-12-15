#Requires AutoHotkey v2.0
#SingleInstance Force
#DllLoad "oleacc.dll"
Persistent()

; ==============================================================================
; CXR 報告助手 - INFINITT PACS 舊片日期與檢查名稱擷取腳本 (AutoHotkey v2)
; 使用方式：手動雙擊啟動本腳本（常駐於系統列，不自動開機啟動）。
; 運作原理：
;   1. 監聽瀏覽器分頁標題暗號：[CXR_PACS_FETCH:<requestId>]
;   2. 偵測到暗號後，自動掃描標題含 "INFINITT PACS" 的視窗中
;      ClassNN 為 AfxWnd140u28, AfxWnd140u30, AfxWnd140u32... (偶數遞增) 的控制項文字
;   3. 擷取舊片日期與檢查名稱（例如 "2025-04-14 CXR", "2024/12/21 KUB"）
;      寫入同目錄下的 pacs_dates.js 供網頁即時讀取產生按鈕
; ==============================================================================

SetTitleMatchMode(2)      ; 視窗標題部分符合即可匹配
DetectHiddenText(true)    ; 允許讀取隱藏控制項文字

global SECRET_PREFIX := "[CXR_PACS_FETCH:"
global PACS_WIN_TITLE := "INFINITT PACS"
global g_LastHandledReqId := ""

; 設定系統匣圖示提示與測試選單
A_IconTip := "CXR PACS 舊片擷取助手 (手動啟動)"
A_TrayMenu.Add()
A_TrayMenu.Add("測試擷取 INFINITT PACS 舊片資訊", TestExtractMenuHandler)

TrayTip("已啟動背景監聽，勾選網頁 Comparison 將自動擷取 INFINITT PACS 舊片日期與檢查名稱。", "CXR PACS 擷取助手", 1)

; 每 250ms 檢查一次瀏覽器視窗標題是否出現暗號
SetTimer(WatchBrowserTitle, 250)

WatchBrowserTitle() {
    global SECRET_PREFIX, g_LastHandledReqId
    SetTitleMatchMode(2)

    browserWins := []
    try browserWins := WinGetList(SECRET_PREFIX)
    if (browserWins.Length == 0)
        return

    for hwnd in browserWins {
        winTitle := ""
        try winTitle := WinGetTitle(hwnd)
        if (winTitle == "")
            continue

        if RegExMatch(winTitle, "\[CXR_PACS_FETCH:(\d+)\]", &m) {
            reqId := m[1]
            if (reqId != "" && reqId != g_LastHandledReqId) {
                g_LastHandledReqId := reqId
                res := ExtractInfinittPacsStudies()
                WriteStudiesResponseJs(reqId, res.foundPacs, res.items)
            }
        }
    }
}

ExtractInfinittPacsStudies() {
    global PACS_WIN_TITLE
    SetTitleMatchMode(2)
    DetectHiddenText(true)

    pacsWins := []
    try pacsWins := WinGetList(PACS_WIN_TITLE)

    if (pacsWins.Length == 0) {
        return { foundPacs: false, items: [], debugLines: [] }
    }

    items := []
    seenLabels := Map()
    debugLines := []

    for pacsHwnd in pacsWins {
        ctrlNames := []
        try ctrlNames := WinGetControls(pacsHwnd)
        catch
            continue

        allChildHwnds := []
        try allChildHwnds := WinGetControlsHwnd(pacsHwnd)

        ctrlExists := Map()
        evenNums := []
        seenNums := Map()

        for name in ctrlNames {
            ctrlExists[name] := true
            if RegExMatch(name, "^AfxWnd140u(\d+)$", &cm) {
                num := Integer(cm[1])
                if (num >= 28 && Mod(num, 2) == 0 && !seenNums.Has(num)) {
                    seenNums[num] := true
                    evenNums.Push(num)
                }
            }
        }

        SortNumberArray(evenNums)

        for num in evenNums {
            classNN := "AfxWnd140u" . num
            rawText := GetTargetControlText(classNN, pacsHwnd, allChildHwnds)
            cleanOneLine := Trim(RegExReplace(rawText, "\s+", " "))

            if (cleanOneLine == "")
                continue

            debugLines.Push(classNN . " => " . cleanOneLine)
            parsedList := ParseStudiesFromText(rawText)

            ; 若該偶數控制項僅有日期而無檢查名稱，嘗試從相鄰奇數控制項 AfxWnd140u(num+1) 補齊檢查名稱
            if (parsedList.Length == 1 && parsedList[1].exam == "") {
                nextClassNN := "AfxWnd140u" . (num + 1)
                if ctrlExists.Has(nextClassNN) {
                    nextText := GetTargetControlText(nextClassNN, pacsHwnd, allChildHwnds)
                    if (Trim(nextText) != "" && FindDateMatches(nextText).Length == 0) {
                        fallbackExam := CleanExamName(nextText)
                        if (fallbackExam != "") {
                            parsedList[1].exam := fallbackExam
                            parsedList[1].label := parsedList[1].date . " " . fallbackExam
                        }
                    }
                }
            }

            for item in parsedList {
                if !seenLabels.Has(item.label) {
                    seenLabels[item.label] := true
                    items.Push(item)
                }
            }
        }
    }

    return { foundPacs: true, items: items, debugLines: debugLines }
}

GetTargetControlText(classNN, pacsHwnd, allChildHwnds) {
    combined := ""

    ; 1. 直接以 ControlGetText 讀取該 ClassNN
    try {
        t1 := ControlGetText(classNN, pacsHwnd)
        if (t1 != "")
            combined .= t1 . "`n"
    }

    ctrlHwnd := 0
    try ctrlHwnd := ControlGetHwnd(classNN, pacsHwnd)
    if (!ctrlHwnd)
        return combined

    ; 2. 檢查隸屬於該控制項之下的子控制項文字
    for childHwnd in allChildHwnds {
        if (childHwnd != ctrlHwnd && DllCall("user32\IsChild", "Ptr", ctrlHwnd, "Ptr", childHwnd, "Int")) {
            try {
                cTxt := ControlGetText(childHwnd)
                if (cTxt != "")
                    combined .= cTxt . "`n"
            }
        }
    }

    ; 3. 若上述皆為空，嘗試透過 MSAA (IAccessible) 讀取 Name / Value
    if (Trim(combined) == "") {
        accTxt := GetAccText(ctrlHwnd)
        if (accTxt != "")
            combined .= accTxt . "`n"
    }

    return combined
}

GetAccText(hwnd) {
    static IID_IAccessible := Buffer(16, 0)
    static isInit := DllCall("ole32\CLSIDFromString", "WStr", "{618736E0-3C3D-11CF-810C-00AA00389B71}", "Ptr", IID_IAccessible)

    pAcc := 0
    hr := DllCall("oleacc\AccessibleObjectFromWindow", "Ptr", hwnd, "UInt", 0xFFFFFFFC, "Ptr", IID_IAccessible, "Ptr*", &pAcc)
    if (hr != 0 || !pAcc)
        return ""

    acc := ComValue(9, pAcc, 1) ; VT_DISPATCH = 9
    out := ""
    try {
        n0 := acc.accName(0)
        if (n0 != "")
            out .= n0 . "`n"
    }
    try {
        v0 := acc.accValue(0)
        if (v0 != "")
            out .= v0 . "`n"
    }

    childCount := 0
    try childCount := Integer(acc.accChildCount)
    if (childCount > 0) {
        limit := childCount > 32 ? 32 : childCount
        Loop limit {
            idx := A_Index
            try {
                ni := acc.accName(idx)
                if (ni != "")
                    out .= ni . "`n"
            }
            try {
                vi := acc.accValue(idx)
                if (vi != "")
                    out .= vi . "`n"
            }
        }
    }
    return out
}

FindDateMatches(text) {
    matches := []
    if (Trim(text) == "")
        return matches

    monthMap := Map(
        "jan", "01", "feb", "02", "mar", "03", "apr", "04", "may", "05", "jun", "06",
        "jul", "07", "aug", "08", "sep", "09", "oct", "10", "nov", "11", "dec", "12"
    )

    ; 單一整合正規表示式依序匹配常見 PACS 日期格式（保留原始分隔符如 2025-04-14 或 2024/12/21）
    ; Group 1..4 : YYYY[-/.]MM[-/.]DD (m[2]=sep)
    ; Group 5..8 : MM[-/.]DD[-/.]YYYY (m[6]=sep)
    ; Group 9..11: DD-MMM-YYYY
    ; Group 12..14: YYYYMMDD (緊湊 8 碼 DICOM 日期)
    pattern := "i)(?<!\d)(?:"
        . "((?:19|20)\d{2})([-/.])(0?[1-9]|1[0-2])\2(0?[1-9]|[12]\d|3[01])"
        . "|(0?[1-9]|1[0-2])([-/.])(0?[1-9]|[12]\d|3[01])\6((?:19|20)\d{2})"
        . "|(0?[1-9]|[12]\d|3[01])[-\s](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\s,]+((?:19|20)\d{2})"
        . "|((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])"
        . ")(?!\d)"

    pos := 1
    while (pos := RegExMatch(text, pattern, &m, pos)) {
        dateStr := ""
        if (m[1] != "") {
            sep := (m[2] == "/") ? "/" : "-"
            dateStr := Format("{:04d}" . sep . "{:02d}" . sep . "{:02d}", Integer(m[1]), Integer(m[3]), Integer(m[4]))
        } else if (m[5] != "") {
            sep := (m[6] == "/") ? "/" : "-"
            dateStr := Format("{:04d}" . sep . "{:02d}" . sep . "{:02d}", Integer(m[8]), Integer(m[5]), Integer(m[7]))
        } else if (m[9] != "") {
            mmStr := monthMap[StrLower(m[10])]
            dateStr := Format("{:04d}-{}-{:02d}", Integer(m[11]), mmStr, Integer(m[9]))
        } else if (m[12] != "") {
            dateStr := Format("{:04d}-{:02d}-{:02d}", Integer(m[12]), Integer(m[13]), Integer(m[14]))
        }

        if (dateStr != "") {
            matches.Push({ pos: m.Pos, len: m.Len, date: dateStr })
        }
        pos := m.Pos + (m.Len > 0 ? m.Len : 1)
    }

    return matches
}

ParseStudiesFromText(rawText) {
    studies := []
    matches := FindDateMatches(rawText)
    if (matches.Length == 0)
        return studies

    if (matches.Length == 1) {
        dm := matches[1]
        ; 將日期以外的前後文字合併清理出檢查名稱
        rest := SubStr(rawText, 1, dm.pos - 1) . " " . SubStr(rawText, dm.pos + dm.len)
        exam := CleanExamName(rest)
        label := (exam != "") ? (dm.date . " " . exam) : dm.date
        studies.Push({ date: dm.date, exam: exam, label: label })
        return studies
    }

    ; 若同一控制項內含多筆日期，依區段擷取對應檢查名稱
    totalLen := StrLen(rawText)
    for idx, dm in matches {
        segStart := dm.pos + dm.len
        segEnd := (idx < matches.Length) ? (matches[idx + 1].pos - 1) : totalLen
        segLen := segEnd - segStart + 1
        rest := (segLen > 0) ? SubStr(rawText, segStart, segLen) : ""
        if (Trim(rest) == "" && idx == 1 && dm.pos > 1) {
            rest := SubStr(rawText, 1, dm.pos - 1)
        }
        exam := CleanExamName(rest)
        label := (exam != "") ? (dm.date . " " . exam) : dm.date
        studies.Push({ date: dm.date, exam: exam, label: label })
    }

    return studies
}

CleanExamName(str) {
    if (Trim(str) == "")
        return ""

    s := str
    ; 移除時間格式 HH:MM:SS 或 HH:MM (含可選 AM/PM)
    s := RegExReplace(s, "i)(?<!\d)(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:\s*[ap]\.?m\.?)?(?!\d)", " ")

    ; 移除緊湊 6 碼時間 HHMMSS（若存在）
    s := RegExReplace(s, "(?<!\d)(?:[01]\d|2[0-3])[0-5]\d[0-5]\d(?!\d)", " ")

    ; 將換行與連續空白合併為單一空白
    s := RegExReplace(s, "[\r\n\t]+", " ")
    s := RegExReplace(s, "\s+", " ")

    ; 去除頭尾分隔符號
    s := RegExReplace(s, "^[\s\-/|,:;._~]+", "")
    s := RegExReplace(s, "[\s\-/|,:;._~]+$", "")
    s := Trim(s)

    if (StrLen(s) > 36)
        s := Trim(SubStr(s, 1, 36)) . "..."

    return s
}

WriteStudiesResponseJs(reqId, foundPacs, items) {
    outPath := A_ScriptDir . "\pacs_dates.js"
    tmpPath := A_ScriptDir . "\pacs_dates.tmp"

    itemsJson := "["
    for idx, item in items {
        if (idx > 1)
            itemsJson .= ", "
        itemsJson .= '{ date: "' . JsEscape(item.date) . '", exam: "' . JsEscape(item.exam) . '", label: "' . JsEscape(item.label) . '" }'
    }
    itemsJson .= "]"

    nowStr := FormatTime(, "yyyy-MM-dd HH:mm:ss")
    foundStr := foundPacs ? "true" : "false"

    jsContent := "window.__handlePacsDatesResponse && window.__handlePacsDatesResponse({`r`n"
        . '  requestId: "' . JsEscape(reqId) . '",`r`n'
        . "  foundPacs: " . foundStr . ",`r`n"
        . "  items: " . itemsJson . ",`r`n"
        . '  updatedAt: "' . nowStr . '"`r`n'
        . "});`r`n"

    try {
        f := FileOpen(tmpPath, "w", "UTF-8-RAW")
        f.Write(jsContent)
        f.Close()

        Loop 5 {
            try {
                FileMove(tmpPath, outPath, 1)
                break
            } catch {
                Sleep(30)
            }
        }
    }
}

JsEscape(str) {
    s := StrReplace(str, "\", "\\")
    s := StrReplace(s, '"', '\"')
    s := StrReplace(s, "`r", "")
    s := StrReplace(s, "`n", " ")
    return s
}

SortNumberArray(arr) {
    if (arr.Length <= 1)
        return
    Loop arr.Length - 1 {
        i := A_Index + 1
        key := arr[i]
        j := i - 1
        while (j >= 1 && arr[j] > key) {
            arr[j + 1] := arr[j]
            j -= 1
        }
        arr[j + 1] := key
    }
}

TestExtractMenuHandler(*) {
    res := ExtractInfinittPacsStudies()
    if (!res.foundPacs) {
        MsgBox("未偵測到標題包含 '" . PACS_WIN_TITLE . "' 的視窗！`n請確認 INFINITT PACS 已開啟。", "PACS 擷取測試", "Icon!")
        return
    }

    msg := "已偵測到 INFINITT PACS 視窗。`n`n"
    msg .= "擷取到的舊片項目共 " . res.items.Length . " 筆：`n"
    if (res.items.Length > 0) {
        for idx, it in res.items
            msg .= "  " . idx . ". " . it.label . "`n"
    } else {
        msg .= "  (無匹配舊片項目)`n"
    }

    if (res.debugLines.Length > 0) {
        msg .= "`n控制項原始文字 (前 15 筆)：`n"
        limit := res.debugLines.Length > 15 ? 15 : res.debugLines.Length
        Loop limit {
            msg .= "  " . res.debugLines[A_Index] . "`n"
        }
    } else {
        msg .= "`n未在 AfxWnd140u28, 30, 32... 讀取到控制項文字。"
    }

    MsgBox(msg, "PACS 擷取測試結果", "Iconi")
}
