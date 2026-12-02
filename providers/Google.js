.pragma library
.import "../logic/Errors.js" as Errors
.import "../logic/Languages.js" as Languages

// Unofficial translate.googleapis.com (client=gtx). No key; Google rate-limits
// shared IPs (CGNAT) with HTTP 429 or an HTML "Sorry..." page.
var id = "google"
var label = "Google"
var unstable = true
var needsKey = false

var URL = "https://translate.googleapis.com/translate_a/single"
var GET_LIMIT = 6000  // encoded query length above which we POST instead

var CODES = { "zh-Hans": "zh-CN", "zh-Hant": "zh-TW", "he": "iw", "pt-BR": "pt", "nb": "no" }

function code(target) {
  var c = Languages.normalize(target)
  return CODES[c] || c
}

function isConfigured() { return true }
function supports(target) { return !!Languages.normalize(target) }

function requests(text, target) {
  var base = URL + "?client=gtx&sl=auto&dt=t&tl=" + encodeURIComponent(code(target))
  var q = encodeURIComponent(String(text))
  if (q.length <= GET_LIMIT) return [{ method: "GET", url: base + "&q=" + q, headers: {} }]
  return [{
    method: "POST", url: base,
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: "q=" + q
  }]
}

function parse(res) {
  if (res.status === 429 || (Errors.looksLikeHtml(res.body) && /sorry/i.test(res.body)))
    return Errors.make(Errors.RATE_LIMIT, "HTTP 429", 429)
  if (res.status !== 200) return Errors.fromStatus(res.status)
  var data = Errors.parseJson(res.body)
  if (!Array.isArray(data) || !Array.isArray(data[0])) return Errors.make(Errors.BAD_RESPONSE, "unexpected response", 200)
  var out = ""
  for (var i = 0; i < data[0].length; i++) {
    var seg = data[0][i]
    if (Array.isArray(seg) && typeof seg[0] === "string") out += seg[0]
  }
  if (!out) return Errors.make(Errors.BAD_RESPONSE, "empty translation", 200)
  return { text: out, detected: Languages.normalize(typeof data[2] === "string" ? data[2] : "") }
}
