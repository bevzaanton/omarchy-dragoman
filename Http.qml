import QtQuick
import "logic/Limits.js" as Limits

// Executes provider requests with a timeout and a response-size cap.
// execute(request, callback) calls back exactly once with
// { status, body } or { status: 0, body: "", error }.
Item {
  id: root
  visible: false

  Component {
    id: timerComponent
    Timer { repeat: false }
  }

  function execute(req, callback) {
    var done = false
    var xhr = new XMLHttpRequest()
    var timer = timerComponent.createObject(root, { interval: req.timeout || Limits.TIMEOUT_MS })

    function finish(result) {
      if (done) return
      done = true
      timer.stop()
      timer.destroy()
      callback(result)
    }

    timer.triggered.connect(function() {
      finish({ status: 0, body: "", error: "timeout" })
      xhr.abort()
    })

    xhr.onreadystatechange = function() {
      if (xhr.readyState !== XMLHttpRequest.DONE || done) return
      var body = String(xhr.responseText || "")
      if (body.length > Limits.MAX_RESPONSE_CHARS)
        return finish({ status: 0, body: "", error: "response too large" })
      if (xhr.status === 0) return finish({ status: 0, body: "", error: "no connection" })
      finish({ status: xhr.status, body: body })
    }

    try {
      xhr.open(req.method || "GET", req.url)
      var h = req.headers || {}
      for (var k in h) xhr.setRequestHeader(k, h[k])
      xhr.send(req.body === undefined ? null : req.body)
      timer.start()
    } catch (e) {
      finish({ status: 0, body: "", error: "request failed" })
    }
  }
}
