#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent()

; ==============================================================================
; CXR 報告助手 - 即時同步報告至 chk060 放射科檢查結果登錄系統 (AutoHotkey v2)
; 使用方式：
;   1. 手動雙擊啟動本腳本（常駐於系統匣，監聽本機 http://127.0.0.1:27182）。
;   2. 在網頁右上角「設定 → 報告傳送模式」切換為「即時同步」。
; 運作原理：
;   - 網頁報告內容每次變更時，會透過本機 HTTP POST (127.0.0.1:27182/sync)
;     將完整報告 UTF-8 純文字傳送至本腳本（不佔用剪貼簿，亦支援 GitHub Pages）。
;   - 本腳本將換行正規化為 CRLF 後，直接寫入標題包含
;     "chk060 放射科檢查結果登錄系統" 視窗中之 ClassNN: ThunderRT6TextBox14。
; ==============================================================================

SetTitleMatchMode(2)
DetectHiddenText(true)

global LISTEN_PORT := 27182
global TARGET_WIN_TITLE := "chk060 放射科檢查結果登錄系統"
global TARGET_CONTROL := "ThunderRT6TextBox14"
global g_ListenSock := -1
global g_LastSyncedText := ""
global g_LastCtrlHwnd := 0

A_IconTip := "CXR 報告即時同步助手 (127.0.0.1:" . LISTEN_PORT . ")"
A_TrayMenu.Add()
A_TrayMenu.Add("測試偵測 chk060 視窗與控制項", TestTargetMenuHandler)

OnExit(CleanupHttpServer)

if (!StartHttpServer(LISTEN_PORT)) {
    MsgBox(
        "無法啟動本機即時同步服務 (127.0.0.1:" . LISTEN_PORT . ")。`n請確認埠號未被其他程式佔用。",
        "CXR 報告即時同步助手",
        "Iconx"
    )
    ExitApp()
}

TrayTip(
    "已啟動即時同步監聽 (127.0.0.1:" . LISTEN_PORT . ")。`n請在網頁設定將「報告傳送模式」切換為「即時同步」。",
    "CXR 報告即時同步助手",
    1
)

SetTimer(PollHttpServer, 40)

StartHttpServer(port) {
    global g_ListenSock

    wsaData := Buffer(408, 0)
    if (DllCall("ws2_32\WSAStartup", "UShort", 0x0202, "Ptr", wsaData, "Int") != 0)
        return false

    sock := DllCall("ws2_32\socket", "Int", 2, "Int", 1, "Int", 6, "Ptr")
    if (sock == -1)
        return false

    DllCall("ws2_32\setsockopt", "Ptr", sock, "Int", 0xFFFF, "Int", 0x0004, "Int*", 1, "Int", 4, "Int")

    ; sockaddr_in (16 bytes): AF_INET=2, htons(port), 127.0.0.1 (0x0100007F)
    addr := Buffer(16, 0)
    NumPut("UShort", 2, addr, 0)
    NumPut("UShort", DllCall("ws2_32\htons", "UShort", port, "UShort"), addr, 2)
    NumPut("UInt", 0x0100007F, addr, 4)

    if (DllCall("ws2_32\bind", "Ptr", sock, "Ptr", addr, "Int", 16, "Int") != 0) {
        DllCall("ws2_32\closesocket", "Ptr", sock, "Int")
        return false
    }

    if (DllCall("ws2_32\listen", "Ptr", sock, "Int", 16, "Int") != 0) {
        DllCall("ws2_32\closesocket", "Ptr", sock, "Int")
        return false
    }

    ; 設定為非阻塞模式，避免 Timer 輪詢時卡住系統匣互動
    DllCall("ws2_32\ioctlsocket", "Ptr", sock, "UInt", 0x8004667E, "UInt*", 1, "Int")
    g_ListenSock := sock
    return true
}

CleanupHttpServer(*) {
    global g_ListenSock
    if (g_ListenSock != -1) {
        try DllCall("ws2_32\closesocket", "Ptr", g_ListenSock, "Int")
        g_ListenSock := -1
    }
    try DllCall("ws2_32\WSACleanup", "Int")
}

PollHttpServer() {
    global g_ListenSock
    if (g_ListenSock == -1)
        return

    Loop 8 {
        clientSock := DllCall("ws2_32\accept", "Ptr", g_ListenSock, "Ptr", 0, "Ptr", 0, "Ptr")
        if (clientSock == -1)
            break
        try HandleHttpClient(clientSock)
        try DllCall("ws2_32\closesocket", "Ptr", clientSock, "Int")
    }
}

HandleHttpClient(clientSock) {
    ; 設為非阻塞並於短時間內收齊 Header 與 Body
    DllCall("ws2_32\ioctlsocket", "Ptr", clientSock, "UInt", 0x8004667E, "UInt*", 1, "Int")

    rawBuf := Buffer(65536, 0)
    totalBytes := 0
    headerEndOffset := 0
    contentLength := 0
    chunk := Buffer(8192, 0)
    startTick := A_TickCount

    while (A_TickCount - startTick < 250) {
        n := DllCall("ws2_32\recv", "Ptr", clientSock, "Ptr", chunk, "Int", chunk.Size, "Int", 0, "Int")
        if (n > 0) {
            if (totalBytes + n > rawBuf.Size) {
                newBuf := Buffer(totalBytes + n + 8192, 0)
                DllCall("RtlMoveMemory", "Ptr", newBuf, "Ptr", rawBuf, "UPtr", totalBytes)
                rawBuf := newBuf
            }
            DllCall("RtlMoveMemory", "Ptr", rawBuf.Ptr + totalBytes, "Ptr", chunk.Ptr, "UPtr", n)
            totalBytes += n

            if (headerEndOffset == 0) {
                headerEndOffset := FindHeaderEnd(rawBuf, totalBytes)
                if (headerEndOffset > 0) {
                    hdrText := StrGet(rawBuf.Ptr, headerEndOffset, "UTF-8")
                    if RegExMatch(hdrText, "i)Content-Length:\s*(\d+)", &m)
                        contentLength := Integer(m[1])
                }
            }

            if (headerEndOffset > 0 && totalBytes >= headerEndOffset + contentLength)
                break
        } else if (n == 0) {
            break
        } else {
            if (headerEndOffset > 0 && totalBytes >= headerEndOffset + contentLength)
                break
            Sleep(5)
        }
    }

    if (totalBytes == 0 || headerEndOffset == 0)
        return

    headerText := StrGet(rawBuf.Ptr, headerEndOffset, "UTF-8")
    bodyBytes := totalBytes - headerEndOffset
    bodyText := bodyBytes > 0 ? StrGet(rawBuf.Ptr + headerEndOffset, bodyBytes, "UTF-8") : ""

    method := ""
    path := ""
    if RegExMatch(headerText, "^([A-Z]+)\s+([^\s?]+)", &reqLine) {
        method := reqLine[1]
        path := reqLine[2]
    }

    if (method == "OPTIONS") {
        SendHttpResponse(clientSock, "204 No Content", "")
        return
    }

    if (method == "GET" && path == "/ping") {
        SendHttpResponse(clientSock, "200 OK", '{"ok":true,"app":"cxr_live_sync"}')
        return
    }

    if (method == "POST" && path == "/sync") {
        res := SyncReportToChk060(bodyText)
        json := '{"ok":' . (res.ok ? "true" : "false")
            . ',"foundWindow":' . (res.foundWindow ? "true" : "false")
            . ',"foundControl":' . (res.foundControl ? "true" : "false")
            . ',"message":"' . JsonEscape(res.message) . '"}'
        SendHttpResponse(clientSock, "200 OK", json)
        return
    }

    SendHttpResponse(clientSock, "404 Not Found", '{"ok":false,"message":"Not Found"}')
}

FindHeaderEnd(buf, len) {
    if (len < 4)
        return 0
    ptr := buf.Ptr
    limit := len - 4
    i := 0
    while (i <= limit) {
        if (NumGet(ptr, i, "UChar") == 13
            && NumGet(ptr, i + 1, "UChar") == 10
            && NumGet(ptr, i + 2, "UChar") == 13
            && NumGet(ptr, i + 3, "UChar") == 10) {
            return i + 4
        }
        i += 1
    }
    return 0
}

SendHttpResponse(clientSock, statusLine, jsonBody) {
    bodyLen := jsonBody != "" ? StrPut(jsonBody, "UTF-8") - 1 : 0
    respHeader := "HTTP/1.1 " . statusLine . "`r`n"
        . "Content-Type: application/json; charset=utf-8`r`n"
        . "Content-Length: " . bodyLen . "`r`n"
        . "Access-Control-Allow-Origin: *`r`n"
        . "Access-Control-Allow-Methods: GET, POST, OPTIONS`r`n"
        . "Access-Control-Allow-Headers: Content-Type`r`n"
        . "Access-Control-Allow-Private-Network: true`r`n"
        . "Connection: close`r`n`r`n"

    fullResp := respHeader . jsonBody
    bufSize := StrPut(fullResp, "UTF-8") - 1
    outBuf := Buffer(bufSize, 0)
    StrPut(fullResp, outBuf, bufSize, "UTF-8")

    sent := 0
    while (sent < bufSize) {
        n := DllCall("ws2_32\send", "Ptr", clientSock, "Ptr", outBuf.Ptr + sent, "Int", bufSize - sent, "Int", 0, "Int")
        if (n <= 0)
            break
        sent += n
    }
}

SyncReportToChk060(rawText) {
    global TARGET_WIN_TITLE, TARGET_CONTROL, g_LastSyncedText, g_LastCtrlHwnd
    SetTitleMatchMode(2)
    DetectHiddenText(true)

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
            currentText := ""
            try currentText := ControlGetText(ctrlHwnd)
            if (ctrlHwnd != g_LastCtrlHwnd || currentText != reportText) {
                ControlSetText(reportText, ctrlHwnd)
            }
            g_LastCtrlHwnd := ctrlHwnd
            g_LastSyncedText := reportText
            return {
                ok: true,
                foundWindow: true,
                foundControl: true,
                message: "已即時同步至 " . TARGET_CONTROL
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

JsonEscape(str) {
    s := StrReplace(str, "\", "\\")
    s := StrReplace(s, '"', '\"')
    s := StrReplace(s, "`r", "")
    s := StrReplace(s, "`n", " ")
    return s
}

TestTargetMenuHandler(*) {
    global TARGET_WIN_TITLE, TARGET_CONTROL, LISTEN_PORT
    SetTitleMatchMode(2)

    targetWins := []
    try targetWins := WinGetList(TARGET_WIN_TITLE)

    if (targetWins.Length == 0) {
        MsgBox(
            "本機監聽正常 (127.0.0.1:" . LISTEN_PORT . ")`n`n但尚未偵測到標題包含 '" . TARGET_WIN_TITLE . "' 的視窗！",
            "chk060 即時同步測試",
            "Icon!"
        )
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
        MsgBox(
            "偵測成功！`n`n本機服務：127.0.0.1:" . LISTEN_PORT . "`n視窗標題：" . winTitleFound . "`n控制項：" . TARGET_CONTROL . " (已找到)",
            "chk060 即時同步測試",
            "Iconi"
        )
    } else {
        MsgBox(
            "已偵測到 " . targetWins.Length . " 個符合標題的視窗，但找不到控制項：" . TARGET_CONTROL,
            "chk060 即時同步測試",
            "Icon!"
        )
    }
}
