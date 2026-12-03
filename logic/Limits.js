.pragma library

var MAX_INPUT_CHARS = 10000      // longer input is cut and flagged in the UI
var MAX_RESPONSE_BYTES = 524288  // hard cap, enforced by bin/dragoman-http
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
