import QtQuick
import "logic/Limits.js" as Limits

// Executes provider requests with a timeout and a response-size budget.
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

    // Abort outside the XHR callback: Qt keeps reading the reply after the
    // HEADERS_RECEIVED callback returns, and aborting inside it frees the
    // reply under that read (a crash). Later events are ignored via `done`.
    function tooLarge() {
      finish({ status: 0, body: "", error: "response too large" })
      Qt.callLater(function() { xhr.abort() })
    }

    // The size budget is enforced while the response arrives, not after it
    // has been buffered: a declared Content-Length over budget is refused as
    // soon as the headers are in, and every received chunk (LOADING fires per
    // chunk) is measured, so at most one chunk past the limit is ever held.
    xhr.onreadystatechange = function() {
      if (done) return
      if (xhr.readyState === XMLHttpRequest.HEADERS_RECEIVED) {
        if (Limits.declaredTooLarge(xhr.getResponseHeader("Content-Length"))) tooLarge()
        return
      }
      if (xhr.readyState === XMLHttpRequest.LOADING) {
        if (Limits.receivedTooLarge(String(xhr.responseText || "").length)) tooLarge()
        return
      }
      if (xhr.readyState !== XMLHttpRequest.DONE) return
      var body = String(xhr.responseText || "")
      if (Limits.receivedTooLarge(body.length)) return tooLarge()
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
