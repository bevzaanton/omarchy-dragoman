import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "logic/Config.js" as Config
import "logic/Chain.js" as Chain
import "logic/Direction.js" as Direction
import "logic/Hotkeys.js" as Hotkeys
import "logic/Languages.js" as Languages
import "logic/Limits.js" as Limits
import "logic/OcrText.js" as OcrText
import "logic/Status.js" as Status
import "providers/DeepL.js" as DeepL
import "providers/Google.js" as Google
import "providers/Mozhi.js" as Mozhi
import "providers/OpenAI.js" as OpenAI

// Dragoman: translate the selection, a screen area (OCR) or typed text.
//
// Entry points: the plugin's own Hyprland global shortcuts
// (dragoman:selection|ocr|input|settings) and shell summon with a payload
// {"mode": "...", "text"?: "..."}.
Item {
  id: root

  property var shell: null
  property var manifest: null
  property bool opened: false

  readonly property string pluginId: (manifest && manifest.id) || "io.github.bevzaanton.dragoman"
  readonly property string pluginDir: String(Qt.resolvedUrl(".")).replace(/^file:\/\//, "").replace(/\/+$/, "")
  readonly property string configDir: (Quickshell.env("XDG_CONFIG_HOME") || (Quickshell.env("HOME") + "/.config")) + "/dragoman"

  readonly property alias strings: strings
  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  // ---- settings ------------------------------------------------------------
  readonly property var env: ({
    omarchyLanguage: Commons.I18n.language === "en" ? "" : Commons.I18n.language,
    locale: Quickshell.env("LC_MESSAGES") || Quickshell.env("LANG") || ""
  })
  readonly property var config: Config.normalize(parseJson(configFile.text()), env)
  readonly property var keys: Config.normalizeKeys(parseJson(keysFile.text()))

  function parseJson(raw) {
    try { return JSON.parse(raw || "{}") } catch (e) { return {} }
  }

  FileView {
    id: configFile
    path: root.configDir + "/config.json"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
  }
  FileView {
    id: keysFile
    path: root.configDir + "/keys.json"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
  }

  // ---- session state ---------------------------------------------------------
  property string sourceText: ""
  property string resultText: ""
  property string statusText: ""
  property bool statusIsError: false
  property bool busy: false
  property int seq: 0
  // Quick switches in the popup; they start from the settings and last for
  // the shell session.
  property string target: config.target
  property string provider: config.provider
  property var installedTesseract: []
  property string view: "translate"
  property string settingsMessage: ""
  property bool settingsMessageIsError: false

  readonly property var providerModules: ({ deepl: DeepL, google: Google, mozhi: Mozhi, openai: OpenAI })

  readonly property var targetOptions: {
    var out = [{ value: "auto", label: strings.t("target.auto").arg(config.mine).arg(config.second) }]
    var codes = Languages.ordered([config.mine, config.second].concat(config.recentTargets))
    for (var i = 0; i < codes.length; i++) out.push({ value: codes[i], label: Languages.nativeName(codes[i]) })
    return out
  }

  readonly property var providerOptions: {
    var out = []
    for (var i = 0; i < Config.PROVIDERS.length; i++) {
      var id = Config.PROVIDERS[i]
      var name = Status.providerName(id, id === "openai" ? config.openai.model : "")
      out.push({ value: id, label: providerModules[id].unstable ? strings.t("provider.unstable").arg(name) : name })
    }
    return out
  }

  // ---- shell plugin contract ---------------------------------------------------
  function open(payloadJson) {
    var p = parseJson(payloadJson)
    if (typeof p.text === "string" && p.text) {
      setSource(p.text)
      show()
      translateNow()
      return
    }
    runMode(typeof p.mode === "string" ? p.mode : "input")
  }

  function close() {
    cancelRecording()
    root.opened = false
  }

  function dismiss() {
    cancelRecording()
    root.opened = false
    if (root.shell && typeof root.shell.hide === "function") root.shell.hide(root.pluginId)
  }

  function showTranslator() {
    cancelRecording()
    root.view = "translate"
    show()
  }

  function showSettings() {
    root.view = "settings"
    root.settingsMessage = ""
    refreshBinds()
    show()
  }

  function show() {
    root.opened = true
    Qt.callLater(function() { if (cardLoader.item) cardLoader.item.focusSource(false) })
  }

  function runMode(mode) {
    if (mode === "selection") readSelection()
    else if (mode === "ocr") startOcr()
    else if (mode === "settings") showSettings()
    else {
      root.view = "translate"
      show()
      Qt.callLater(function() { if (cardLoader.item) cardLoader.item.focusSource(true) })
    }
  }

  // ---- translation ---------------------------------------------------------------
  function setStatus(text, isError) {
    root.statusText = text || ""
    root.statusIsError = !!isError
  }

  function setSource(text) {
    debounce.stop()
    root.sourceText = String(text || "")
  }

  function editSource(text) {
    root.sourceText = text
    debounce.restart()
  }

  function chooseTarget(code) {
    root.target = code
    translateNow()
  }

  function chooseProvider(id) {
    root.provider = id
    translateNow()
  }

  function translateNow() {
    debounce.stop()
    var text = root.sourceText
    var mySeq = ++root.seq
    if (!text.trim()) {
      root.busy = false
      root.resultText = ""
      setStatus("")
      return
    }
    var truncated = text.length > Limits.MAX_INPUT_CHARS
    if (truncated) text = text.slice(0, Limits.MAX_INPUT_CHARS)

    root.busy = true
    setStatus(strings.t("status.translating"))
    var plan = Direction.plan({ target: root.target, mine: config.mine, second: config.second, text: text })
    var order = Chain.buildOrder(root.provider, config.fallback.order, config.fallback.enabled, Config.PROVIDERS)
    var activeProvider = root.provider
    var model = config.openai.model
    Chain.run({
      text: text,
      plan: plan,
      order: order,
      providers: root.providerModules,
      cfg: Config.providerCfg(config, keys, Quickshell.env("DEEPL_AUTH_KEY"))
    }, http.execute, function(r) {
      if (mySeq !== root.seq) return  // a newer request superseded this one
      root.busy = false
      if (r.ok) root.resultText = r.text
      var line = Status.line(r, activeProvider, function(k) { return strings.t(k) }, model, Commons.I18n.language)
      if (r.ok && truncated) line += " · " + strings.t("status.truncated").arg(Limits.MAX_INPUT_CHARS)
      setStatus(line, !r.ok)
      console.log("[dragoman] " + (r.ok ? "ok " + r.provider + " " + r.target : "failed") + " attempts=" + JSON.stringify(r.attempts))
    })
  }

  Http { id: http }

  Timer {
    id: debounce
    interval: root.config.debounceMs
    onTriggered: root.translateNow()
  }

  // ---- selection / clipboard -------------------------------------------------------
  function readSelection() {
    pasteProc.command = ["timeout", "2", "wl-paste", "--no-newline", "--type", "text"]
      .concat(config.selectionSource === "primary" ? ["--primary"] : [])
    pasteProc.running = true
  }

  Process {
    id: pasteProc
    stdout: StdioCollector {
      id: pasteOut
      onStreamFinished: {
        var pasted = String(pasteOut.text || "").slice(0, Limits.MAX_INPUT_CHARS * 2)
        if (!pasted.trim()) {
          root.setSource("")
          root.resultText = ""
          root.show()
          root.setStatus(strings.t(root.config.selectionSource === "primary" ? "status.selectionEmpty" : "status.clipboardEmpty"), true)
          return
        }
        root.setSource(pasted.trim())
        root.show()
        root.translateNow()
      }
    }
  }

  // ---- OCR -------------------------------------------------------------------------
  function startOcr() {
    // Pressed again while selecting: cancel the selection, like Omarchy's own
    // screenshot keys. slurp exits, so the helper reports "cancelled".
    if (ocrProc.running) {
      exec.run(["pkill", "-x", "slurp"], function() {})
      return
    }
    // Hide the popup first so it is never part of the captured area.
    if (root.opened) {
      root.opened = false
      ocrDelay.restart()
    } else {
      launchOcr()
    }
  }

  function launchOcr() {
    var langs = Languages.tesseractLangs(Config.ocrLanguages(config), installedTesseract)
    ocrProc.command = [root.pluginDir + "/bin/dragoman-ocr", langs || "eng", config.ocr.freeze ? "1" : "0"]
    ocrProc.running = true
  }

  Timer { id: ocrDelay; interval: 180; onTriggered: root.launchOcr() }

  Process {
    id: ocrProc
    stdout: StdioCollector { id: ocrOut }
    stderr: StdioCollector { id: ocrErr }
    onExited: function(code) {
      if (code === 1) return  // selection cancelled
      if (code === 3) {
        root.show()
        root.setStatus(strings.t("status.ocrMissing").arg(String(ocrErr.text || "").trim().slice(0, 40)), true)
        return
      }
      if (code !== 0) {
        root.show()
        root.setStatus(strings.t("status.ocrFailed"), true)
        return
      }
      var text = OcrText.clean(ocrOut.text)
      root.setSource(text)
      root.show()
      if (!text) {
        root.resultText = ""
        root.setStatus(strings.t("status.ocrEmpty"), true)
        return
      }
      root.translateNow()
    }
  }

  Process {
    id: tesseractLangsProc
    command: ["tesseract", "--list-langs"]
    running: true
    stdout: StdioCollector { onStreamFinished: root.installedTesseract = Languages.parseTesseractList(text) }
  }

  // ---- copy ------------------------------------------------------------------------
  property string pendingCopy: ""

  function copyResult() {
    if (!root.resultText || copyProc.running) return
    root.pendingCopy = root.resultText
    copyProc.stdinEnabled = true
    copyProc.running = true
  }

  Process {
    id: copyProc
    command: ["wl-copy"]
    onStarted: {
      write(root.pendingCopy)
      stdinEnabled = false
    }
    onExited: function(code) {
      if (code !== 0) return
      root.setStatus(strings.t("status.copied"))
      if (root.config.closeAfterCopy) root.dismiss()
    }
  }


  // ---- settings: files -------------------------------------------------------------
  Exec { id: exec }

  function settingsNote(text, isError) {
    root.settingsMessage = text || ""
    root.settingsMessageIsError = !!isError
  }

  function writeConfig(next) {
    exec.run(["mkdir", "-p", root.configDir], function(code) {
      if (code !== 0) return settingsNote(strings.t("settings.writeFailed").arg(root.configDir), true)
      configFile.setText(JSON.stringify(next, null, 2) + "\n")
      settingsNote(strings.t("settings.saved"))
    })
  }

  function updateConfig(path, value) {
    var next = Config.normalize(Config.set(root.config, path, value), root.env)
    if (path === "provider") root.provider = next.provider
    if (path === "hotkeys" || path.indexOf("hotkey") === 0 || path === "selectionSource") refreshConflicts(next)
    writeConfig(next)
  }

  // keys.json is created readable by the user only.
  function writeKeys(next) {
    var path = root.configDir + "/keys.json"
    exec.run(["sh", "-c", 'umask 077 && mkdir -p "$(dirname "$1")" && cat > "$1.tmp" && chmod 600 "$1.tmp" && mv -f "$1.tmp" "$1"', "sh", path],
      function(code) {
        if (code !== 0) return settingsNote(strings.t("settings.writeFailed").arg(path), true)
        keysFile.reload()
        settingsNote(strings.t("settings.saved"))
      }, JSON.stringify(next, null, 2) + "\n")
  }

  function saveDeeplKey(key) {
    writeKeys({ deepl: String(key || "").trim(), openai: root.keys.openai })
  }

  readonly property string llmKey: Config.keyFor(root.keys, root.config.openai.baseUrl)

  function saveLlmKey(key) {
    writeKeys(Config.withOpenAIKey(root.keys, root.config.openai.baseUrl, key))
  }

  // ---- settings: hotkeys ------------------------------------------------------------
  readonly property string hyprDir: (Quickshell.env("XDG_CONFIG_HOME") || (Quickshell.env("HOME") + "/.config")) + "/hypr"
  readonly property bool hyprConnected: Hotkeys.isRequired(hyprlandLuaFile.text())
  property var hyprBinds: []
  property var hotkeyConflicts: ({})
  property string recordingAction: ""

  FileView {
    id: hyprlandLuaFile
    path: root.hyprDir + "/hyprland.lua"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
  }
  FileView {
    id: dragomanLuaFile
    path: root.hyprDir + "/dragoman.lua"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
  }

  function refreshBinds() {
    exec.run(["hyprctl", "binds", "-j"], function(code, out) {
      root.hyprBinds = code === 0 ? parseJsonArray(out) : []
      refreshConflicts(root.config)
    })
  }

  function parseJsonArray(raw) {
    try { var v = JSON.parse(raw); return Array.isArray(v) ? v : [] } catch (e) { return [] }
  }

  function refreshConflicts(c) {
    var out = {}
    for (var i = 0; i < Config.HOTKEY_ACTIONS.length; i++) {
      var a = Config.HOTKEY_ACTIONS[i]
      out[a] = Hotkeys.conflicts(c.hotkeys[a], root.hyprBinds)
    }
    root.hotkeyConflicts = out
  }

  function setHotkey(action, combo) {
    var hk = JSON.parse(JSON.stringify(root.config.hotkeys))
    hk[action] = combo
    var rep = JSON.parse(JSON.stringify(root.config.hotkeyReplace))
    rep[action] = false
    var next = Config.normalize(Config.set(Config.set(root.config, "hotkeys", hk), "hotkeyReplace", rep), root.env)
    refreshConflicts(next)
    writeConfig(next)
  }

  function resetHotkeys() {
    var next = Config.normalize(Config.set(Config.set(root.config, "hotkeys", Config.DEFAULT_HOTKEYS),
      "hotkeyReplace", { selection: false, ocr: false, input: false, settings: false }), root.env)
    refreshConflicts(next)
    writeConfig(next)
  }

  // While recording, a submap with no binds except Escape keeps Hyprland from
  // acting on the combination. Escape there resets the submap and tells us.
  readonly property string recordSubmapLua: 'hl.define_submap("dragoman-record", function() '
    + 'hl.bind("Escape", function() hl.dispatch(hl.dsp.submap("reset")) '
    + 'hl.dispatch(hl.dsp.global("dragoman:record-cancel")) end) end)'

  function startRecording(action) {
    root.recordingAction = action
    settingsNote("")
    exec.run(["hyprctl", "eval", root.recordSubmapLua], function() {
      exec.run(["hyprctl", "dispatch", 'hl.dsp.submap("dragoman-record")'], function() {})
    })
    recordTimeout.restart()
    if (cardLoader.item) cardLoader.item.focusRecorder()
  }

  function endRecording() {
    recordTimeout.stop()
    var was = root.recordingAction
    root.recordingAction = ""
    if (was) exec.run(["hyprctl", "dispatch", 'hl.dsp.submap("reset")'], function() {})
  }

  function cancelRecording() {
    if (root.recordingAction) endRecording()
  }

  function finishRecording(combo) {
    var action = root.recordingAction
    endRecording()
    if (!Hotkeys.isAcceptable(combo)) return settingsNote(strings.t("hotkey.invalid"), true)
    setHotkey(action, Hotkeys.normalize(combo))
  }

  Timer { id: recordTimeout; interval: 10000; onTriggered: root.cancelRecording() }

  GlobalShortcut {
    appid: "dragoman"
    name: "record-cancel"
    description: "Dragoman: cancel hotkey recording (internal)"
    onPressed: { root.recordTimeout.stop(); root.recordingAction = "" }
  }

  // Write a Hyprland file, reload, and restore the old content if Hyprland
  // reports new config errors.
  function applyHyprFile(fileView, content, done) {
    var previous = fileView.text()
    exec.run(["hyprctl", "configerrors"], function(c0, before) {
      fileView.setText(content)
      exec.run(["hyprctl", "reload", "config-only"], function() {
        exec.run(["hyprctl", "configerrors"], function(c1, after) {
          var a = String(after || "").trim(), b = String(before || "").trim()
          if (a && a !== b) {
            fileView.setText(previous)
            exec.run(["hyprctl", "reload", "config-only"], function() {})
            done(false, a.split("\n")[0].slice(0, 200))
          } else {
            done(true, "")
          }
        })
      })
    })
  }

  function applyHotkeys() {
    var lua = Hotkeys.generateLua(root.config.hotkeys, {
      selectionSource: root.config.selectionSource,
      replace: root.config.hotkeyReplace
    })
    applyHyprFile(dragomanLuaFile, lua, function(ok, error) {
      if (ok) settingsNote(strings.t("hotkey.applied"))
      else settingsNote(strings.t("hotkey.rolledBack").arg(error), true)
      refreshBinds()
    })
  }

  function connectHyprland() {
    var src = hyprlandLuaFile.text()
    if (!src) return settingsNote(strings.t("settings.writeFailed").arg(root.hyprDir + "/hyprland.lua"), true)
    var backup = root.hyprDir + "/hyprland.lua.bak.dragoman." + Math.floor(Date.now() / 1000)
    exec.run(["cp", "--", root.hyprDir + "/hyprland.lua", backup], function(code) {
      if (code !== 0) return settingsNote(strings.t("settings.writeFailed").arg(backup), true)
      var lua = Hotkeys.generateLua(root.config.hotkeys, {
        selectionSource: root.config.selectionSource,
        replace: root.config.hotkeyReplace
      })
      dragomanLuaFile.setText(lua)
      applyHyprFile(hyprlandLuaFile, Hotkeys.withRequire(src), function(ok, error) {
        if (ok) settingsNote(strings.t("hotkey.applied"))
        else settingsNote(strings.t("hotkey.rolledBack").arg(error), true)
        refreshBinds()
      })
    })
  }

  // ---- global shortcuts ------------------------------------------------------------
  Variants {
    model: ["selection", "ocr", "input", "settings"]
    GlobalShortcut {
      required property string modelData
      appid: "dragoman"
      name: modelData
      description: "Dragoman: " + modelData
      onPressed: root.runMode(modelData)
    }
  }

  // ---- window ----------------------------------------------------------------------
  OverlayWindow {
    id: overlay
    shown: root.opened
    WlrLayershell.namespace: "dragoman"

    Rectangle {
      anchors.fill: parent
      color: Commons.Color.menu.scrim
    }

    MouseArea {
      anchors.fill: parent
      onClicked: root.dismiss()
    }

    Loader {
      id: cardLoader
      anchors.centerIn: parent
      width: Math.min(Style.space(640), overlay.width - Style.gapsOut * 4)
      height: Math.min(Style.space(root.view === "settings" ? 620 : 460), overlay.height - Style.gapsOut * 4)
      active: true
      sourceComponent: TranslatorCard { app: root }
    }
  }
}
