import QtQuick
import Quickshell.Io

// One-shot commands with a callback: run(argv, callback, stdinText).
// callback(exitCode, stdout, stderr). argv is passed as-is (no shell), and
// text for the command goes through stdin, never through argv.
Item {
  id: root
  visible: false

  Component {
    id: procComponent
    Process {
      id: proc
      property var callback: null
      property string input: ""
      property bool hasInput: false
      stdout: StdioCollector { id: out }
      stderr: StdioCollector { id: err }
      onStarted: {
        if (hasInput) {
          write(input)
          stdinEnabled = false
        }
      }
      onExited: function(code) {
        var cb = callback
        var o = String(out.text || ""), e = String(err.text || "")
        Qt.callLater(function() { proc.destroy() })
        if (cb) cb(code, o, e)
      }
    }
  }

  function run(argv, callback, stdinText) {
    var hasInput = stdinText !== undefined && stdinText !== null
    var p = procComponent.createObject(root, {
      command: argv,
      callback: callback || null,
      input: hasInput ? String(stdinText) : "",
      hasInput: hasInput,
      stdinEnabled: hasInput
    })
    p.running = true
    return p
  }
}
