.pragma library

// Typed provider errors. The fallback chain moves on for every type except
// "cancelled"; the status line shows the type and a short detail.
var AUTH = "auth"
var RATE_LIMIT = "rate_limit"
var NETWORK = "network"
var UNSUPPORTED = "unsupported_language"
var NOT_CONFIGURED = "not_configured"
var BAD_RESPONSE = "bad_response"

function make(type, detail, status) {
  return { error: true, type: type, detail: String(detail || "").slice(0, 200), status: status || 0 }
}

function isError(x) { return !!(x && x.error === true) }

// Generic HTTP status classification shared by providers.
function fromStatus(status, detail) {
  if (!status) return make(NETWORK, detail || "no response", 0)
  if (status === 401 || status === 403) return make(AUTH, detail || ("HTTP " + status), status)
  if (status === 429) return make(RATE_LIMIT, detail || "HTTP 429", status)
  if (status >= 500) return make(NETWORK, detail || ("HTTP " + status), status)
  return make(BAD_RESPONSE, detail || ("HTTP " + status), status)
}

function parseJson(body) {
  try { return JSON.parse(body) } catch (e) { return undefined }
}

function looksLikeHtml(body) {
  return /^\s*</.test(String(body || ""))
}
