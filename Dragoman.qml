import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland

// Phase-0 probe: checks the shell environment, no UI.
Item {
  id: root
  property var shell: null
  property var manifest: null
  property bool opened: false

  function log(msg) { console.log("DRAGOMAN-PROBE " + msg) }

  function open(payloadJson) {
    log("open payload=" + payloadJson)
    var p = {}
    try { p = JSON.parse(payloadJson || "{}") } catch (e) { log("bad json") }
    if (p.mode === "xhr") runXhr()
    else if (p.mode === "primary") primary.running = true
    else if (p.mode === "clip") clip.running = true
    if (shell) shell.hide(manifest.id)
  }
  function close() { opened = false }

  function xhr(label, method, url, body, headers, timeoutMs) {
    var t0 = Date.now()
    var req = new XMLHttpRequest()
    var timer = Qt.createQmlObject('import QtQuick; Timer {}', root)
    timer.interval = timeoutMs
    timer.triggered.connect(function() { log(label + " TIMEOUT abort"); req.abort() })
    req.onreadystatechange = function() {
      if (req.readyState === XMLHttpRequest.DONE) {
        timer.stop()
        log(label + " status=" + req.status + " ms=" + (Date.now() - t0) + " len=" + (req.responseText || "").length
            + " ctype=" + req.getResponseHeader("Content-Type") + " body=" + String(req.responseText).slice(0, 160).replace(/\n/g, " "))
      }
    }
    req.open(method, url)
    for (var h in headers) req.setRequestHeader(h, headers[h])
    req.send(body || null)
    timer.start()
  }

  function runXhr() {
    xhr("deepl-noauth", "POST", "https://api-free.deepl.com/v2/translate",
        JSON.stringify({ text: ["hello"], target_lang: "UK" }),
        { "Content-Type": "application/json", "Authorization": "DeepL-Auth-Key invalid:fx" }, 10000)
    xhr("mozhi", "GET", "https://mozhi.ducks.party/api/translate?engine=duckduckgo&from=auto&to=uk&text=" + encodeURIComponent("good morning"), "", {}, 10000)
    xhr("google", "GET", "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=uk&dt=t&q=" + encodeURIComponent("good morning"), "", {}, 10000)
    xhr("timeout", "GET", "https://10.255.255.1/", "", {}, 1500)
  }

  Process {
    id: primary
    command: ["timeout", "2", "wl-paste", "--primary", "--no-newline", "--type", "text"]
    stdout: StdioCollector { onStreamFinished: root.log("primary stdout=" + JSON.stringify(text.slice(0, 80))) }
    stderr: StdioCollector { onStreamFinished: root.log("primary stderr=" + JSON.stringify(text.slice(0, 80))) }
  }
  Process {
    id: clip
    command: ["timeout", "2", "wl-paste", "--no-newline", "--type", "text"]
    stdout: StdioCollector { onStreamFinished: root.log("clip stdout=" + JSON.stringify(text.slice(0, 80))) }
  }

  GlobalShortcut {
    appid: "dragoman"
    name: "probe"
    description: "Dragoman probe"
    onPressed: root.log("global shortcut pressed")
  }

  Component.onCompleted: log("loaded")
}
