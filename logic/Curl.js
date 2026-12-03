.pragma library
.import "Limits.js" as Limits

// Requests run through bin/dragoman-http (curl) so the response-size budget
// is enforced outside the shell process: the shell never receives more than
// Limits.MAX_RESPONSE_BYTES + 1 bytes, however much a server sends.
//
// The whole request (URL, headers with API keys, body) is handed to curl as a
// config file on stdin. Nothing from it ever appears in argv.

// A value as a double-quoted curl config string.
function quote(value) {
  return "\"" + String(value)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, "\\\"")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t") + "\""
}

// The curl config for a provider request, or null when the request is not
// one we are willing to send.
function config(req) {
  var method = String((req && req.method) || "GET").toUpperCase()
  if (method !== "GET" && method !== "POST") return null
  var url = String((req && req.url) || "")
  if (!/^https?:\/\/[^\s]+$/i.test(url) || url.length > 16384) return null

  var lines = ["url = " + quote(url), "request = " + quote(method)]
  var h = (req && req.headers) || {}
  for (var k in h) {
    var name = String(k), value = String(h[k])
    // No header splitting, and only token characters in names.
    if (!/^[A-Za-z0-9-]+$/.test(name) || /[\r\n\0]/.test(value)) return null
    lines.push("header = " + quote(name + ": " + value))
  }
  if (req && req.body !== undefined && req.body !== null) {
    // data-raw, not data/data-binary: a body starting with "@" must never be
    // read as a file name.
    lines.push("data-raw = " + quote(req.body))
  }
  return lines.join("\n") + "\n"
}

// argv for the helper. Only numbers derived from our own limits.
function argv(helperPath, timeoutMs) {
  var seconds = Math.max(1, Math.ceil(Number(timeoutMs || Limits.TIMEOUT_MS) / 1000))
  return [String(helperPath), String(Limits.MAX_RESPONSE_BYTES), String(seconds)]
}

// UTF-8 length of a JS string.
function utf8Length(s) {
  var n = 0
  s = String(s)
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) { n += 4; i++ }
    else n += 3
  }
  return n
}

// curl exit codes that mean the body went over budget: 63 is --max-filesize
// (declared or counted), 23 is the write error curl gets once `head` has
// taken its fill and closed the pipe.
var TOO_LARGE_EXITS = [23, 63]

// The helper's outcome as { status, body } or { status: 0, body: "", error }.
function result(exitCode, stdout, stderr) {
  if (TOO_LARGE_EXITS.indexOf(exitCode) >= 0) return { status: 0, body: "", error: "response too large" }
  if (exitCode === 28) return { status: 0, body: "", error: "timeout" }
  if (exitCode === 127) return { status: 0, body: "", error: "curl is not installed" }
  if (exitCode !== 0) return { status: 0, body: "", error: "no connection" }
  var body = String(stdout || "")
  if (utf8Length(body) > Limits.MAX_RESPONSE_BYTES) return { status: 0, body: "", error: "response too large" }
  var m = /(\d{3})\s*$/.exec(String(stderr || ""))
  var status = m ? Number(m[1]) : 0
  if (!status) return { status: 0, body: "", error: "no connection" }
  return { status: status, body: body }
}
