.pragma library

var MAX_INPUT_CHARS = 10000      // longer input is cut and flagged in the UI
var MAX_RESPONSE_CHARS = 524288  // responses above this are aborted while they arrive
// A declared Content-Length above this is refused before the body is read.
// UTF-8 needs at most 4 bytes a character, so no response within
// MAX_RESPONSE_CHARS can declare more.
var MAX_RESPONSE_BYTES = MAX_RESPONSE_CHARS * 4
var TIMEOUT_MS = 12000
var LLM_TIMEOUT_MS = 45000
var MAX_TEXT_FIELD = 4096        // settings strings (URLs, models, keys)
var MAX_MOZHI_INSTANCES = 8

// Base URLs we will send text (and possibly a key) to: https anywhere, plain
// http only to this machine (local Ollama, LM Studio, ...).
function isAllowedBaseUrl(url) {
  var s = String(url || "").trim()
  if (s.length > MAX_TEXT_FIELD) return false
  var m = /^(https?):\/\/([^\/?#@\s]+)(\/[^?#\s]*)?$/i.exec(s)
  if (!m) return false
  if (m[1].toLowerCase() === "https") return true
  var host = m[2].toLowerCase().replace(/:\d+$/, "")
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]"
}

// "https://Api.Example.com:8443/v1/" -> "https://api.example.com:8443"
function origin(url) {
  var m = /^(https?):\/\/([^\/?#@\s]+)/i.exec(String(url || "").trim())
  return m ? (m[1].toLowerCase() + "://" + m[2].toLowerCase()) : ""
}

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "")
}

// True when a Content-Length header value announces a body over budget.
// A missing or malformed header is not a reason to refuse: the received size
// is checked as the body arrives instead.
function declaredTooLarge(contentLength) {
  var v = String(contentLength === undefined || contentLength === null ? "" : contentLength).trim()
  if (!/^[0-9]+$/.test(v)) return false
  return Number(v) > MAX_RESPONSE_BYTES
}

// True once the part of the body received so far is over budget.
function receivedTooLarge(chars) {
  return Number(chars) > MAX_RESPONSE_CHARS
}
