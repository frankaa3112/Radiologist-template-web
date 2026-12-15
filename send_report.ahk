#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent()

; ==============================================================================
; CXR 報告助手 - 傳送報告至 chk060 放射科檢查結果登錄系統 (AutoHotkey v2)
; 使用方式：手動雙擊啟動本腳本（常駐於系統列，不自動開機啟動）。
; 運作原理：
;   1. 網頁點擊「傳送報告」時，先將完整報告文字寫入剪貼簿，
;      再於瀏覽器分頁標題加入暗號：[CXR_SEND_REPORT:<requestId>]
;   2. 本腳本偵測到暗號後，從剪貼簿讀取報告文字並正規化換行符號 (CRLF)，
;      直接寫入標題包含 "chk060 放射科檢查結果登錄系統" 視窗中之
;      ClassNN: ThunderRT6TextBox14 控制項
;   3. 將執行結果寫入同目錄下的 send_report_result.js 供網頁即時顯示狀態
; ==============================================================================

SetTitleMatchMode(2)      ; 視窗標題部分符合即可匹配
DetectHiddenText(true)    ; 允許存取隱藏文字/控制項

global SECRET_PREFIX := "[CXR_SEND_REPORT:"
global TARGET_WIN_TITLE := "chk060 放射科檢查結果登錄系統"
global TARGET_CONTROL := "ThunderRT6TextBox14"
global g_LastHandledReqId := ""

; 設定系統匣圖示提示與測試選單
A_IconTip := "CXR 報告傳送助手 (chk060)"
A_TrayMenu.Add()
A_TrayMenu.Add("測試偵測 chk060 視窗與控制項", TestTargetMenuHandler)

TrayTip("已啟動背景監聽，點擊網頁「傳送報告」將自動發送至 chk060 放射科檢查結果登錄系統。", "CXR 報告傳送助手", 1)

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

        if RegExMatch(winTitle, "\[CXR_SEND_REPORT:(\d+)\]", &m) {
            reqId := m[1]
            if (reqId != "" && reqId != g_LastHandledReqId) {
                g_LastHandledReqId := reqId
                reportText := A_Clipboard
                res := SendReportToChk060(reportText)
                WriteSendResultJs(reqId, res)
            }
        }
    }
}

SendReportToChk060(rawText) {
    global TARGET_WIN_TITLE, TARGET_CONTROL
    SetTitleMatchMode(2)
    DetectHiddenText(true)

    if (Trim(rawText) == "") {
        return {
            ok: false,
            foundWindow: false,
            foundControl: false,
            message: "剪貼簿中沒有報告文字內容"
        }
    }

    ; VB6 ThunderRT6TextBox 需要 CRLF (`r`n) 才能正確換行顯示
    reportText := StrReplace(rawText, "`r`n", "`n")
    reportText := StrReplace(reportText, "`r", "`n")
    reportText := StrReplace(reportText, "`n", "`r`n")

    targetWins := []
    try targetWins := WinGetList(TARGET_WIN_TITLE)

    if (targetWins.Length == 0) {
        return {
            ok: false,
            foundWindow: false,
            foundControl: false,
            message: "未偵測到標題包含 '" . TARGET_WIN_TITLE . "' 的視窗"
        }
    }

    lastErr := ""
    for targetHwnd in targetWins {
        ctrlHwnd := 0
        try ctrlHwnd := ControlGetHwnd(TARGET_CONTROL, targetHwnd)
        catch as err {
            lastErr := err.Message
            continue
        }

        if (!ctrlHwnd)
            continue

        try {
            ControlSetText(reportText, ctrlHwnd)
            return {
                ok: true,
                foundWindow: true,
                foundControl: true,
                message: "已成功將報告傳送至 " . TARGET_CONTROL
            }
        } catch as err {
            lastErr := err.Message
        }
    }

    errMsg := "已找到目標視窗，但無法寫入控制項 " . TARGET_CONTROL
    if (lastErr != "")
        errMsg .= " (" . lastErr . ")"

    return {
        ok: false,
        foundWindow: true,
        foundControl: false,
        message: errMsg
    }
}

WriteSendResultJs(reqId, res) {
    outPath := A_ScriptDir . "\send_report_result.js"
    tmpPath := A_ScriptDir . "\send_report_result.tmp"

    nowStr := FormatTime(, "yyyy-MM-dd HH:mm:ss")
    okStr := res.ok ? "true" : "false"
    foundWinStr := res.foundWindow ? "true" : "false"
    foundCtrlStr := res.foundControl ? "true" : "false"

    jsContent := "window.__handleSendReportResponse && window.__handleSendReportResponse({`r`n"
        . '  requestId: "' . JsEscape(reqId) . '",`r`n'
        . "  ok: " . okStr . ",`r`n"
        . "  foundWindow: " . foundWinStr . ",`r`n"
        . "  foundControl: " . foundCtrlStr . ",`r`n"
        . '  message: "' . JsEscape(res.message) . '",`r`n'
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

TestTargetMenuHandler(*) {
    global TARGET_WIN_TITLE, TARGET_CONTROL
    SetTitleMatchMode(2)

    targetWins := []
    try targetWins := WinGetList(TARGET_WIN_TITLE)

    if (targetWins.Length == 0) {
        MsgBox("未偵測到標題包含 '" . TARGET_WIN_TITLE . "' 的視窗！`n請確認系統已開啟。", "chk060 偵測測試", "Icon!")
        return
    }

    foundCtrl := false
    winTitleFound := ""
    for targetHwnd in targetWins {
        try {
            ctrlHwnd := ControlGetHwnd(TARGET_CONTROL, targetHwnd)
            if (ctrlHwnd) {
                foundCtrl := true
                winTitleFound := WinGetTitle(targetHwnd)
                break
            }
        }
    }

    if (foundCtrl) {
        MsgBox("偵測成功！`n`n視窗標題：" . winTitleFound . "`n控制項：" . TARGET_CONTROL . " (已找到)", "chk060 偵測測試", "Iconi")
    } else {
        MsgBox("已偵測到 " . targetWins.Length . " 個符合標題的視窗，但找不到控制項：" . TARGET_CONTROL, "chk060 偵測測試", "Icon!")
    }
}
