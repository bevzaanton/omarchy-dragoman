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
    root.opened = false
  }

  function dismiss() {
    root.opened = false
    if (root.shell && typeof root.shell.hide === "function") root.shell.hide(root.pluginId)
  }

  function show() {
    root.opened = true
    Qt.callLater(function() { if (cardLoader.item) cardLoader.item.focusSource(false) })
  }

  function runMode(mode) {
    if (mode === "selection") readSelection()
    else if (mode === "ocr") startOcr()
    else if (mode === "settings") show()  // settings view comes with phase 5
    else {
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
      var line = Status.line(r, activeProvider, function(k) { return strings.t(k) }, model)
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
    if (ocrProc.running) return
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
      height: Math.min(Style.space(460), overlay.height - Style.gapsOut * 4)
      active: true
      sourceComponent: TranslatorCard { app: root }
    }
  }
}
