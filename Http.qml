import QtQuick
import "logic/Curl.js" as Curl
import "logic/Limits.js" as Limits

// Executes provider requests through bin/dragoman-http (curl). The response
// size is capped outside the shell process, so a server can never make the
// shell buffer more than Limits.MAX_RESPONSE_BYTES; the request itself,
// API keys included, travels on stdin and never in argv.
//
// execute(request, callback) calls back exactly once with
// { status, body } or { status: 0, body: "", error }.
Item {
  id: root
  visible: false

  readonly property string helper: String(Qt.resolvedUrl("bin/dragoman-http")).replace(/^file:\/\//, "")

  Exec { id: exec }

  Component {
    id: timerComponent
    Timer { repeat: false }
  }

  function execute(req, callback) {
    var done = false
    var timeout = req.timeout || Limits.TIMEOUT_MS
    // curl enforces the timeout itself; this is a backstop a little later.
    var timer = timerComponent.createObject(root, { interval: timeout + 3000 })

    function finish(result) {
      if (done) return
      done = true
      timer.stop()
      timer.destroy()
      callback(result)
    }

    timer.triggered.connect(function() { finish({ status: 0, body: "", error: "timeout" }) })

    var cfg = Curl.config(req)
    if (cfg === null) return Qt.callLater(function() { finish({ status: 0, body: "", error: "request failed" }) })

    timer.start()
    exec.run(Curl.argv(root.helper, timeout), function(code, out, err) {
      finish(Curl.result(code, out, err))
    }, cfg)
  }
}
