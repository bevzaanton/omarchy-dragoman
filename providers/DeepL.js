.pragma library
.import "../logic/Errors.js" as Errors
.import "../logic/Languages.js" as Languages

var id = "deepl"
var label = "DeepL"
var unstable = false
var needsKey = true

function endpoint(key) {
  return /:fx$/.test(String(key || "").trim())
    ? "https://api-free.deepl.com/v2/translate"
    : "https://api.deepl.com/v2/translate"
}

function isConfigured(cfg) { return !!(cfg && cfg.deeplKey) }
function supports(target) { return !!Languages.deeplTarget(target) }

function requests(text, target, cfg) {
  var key = String(cfg.deeplKey || "").trim()
  return [{
    method: "POST",
    url: endpoint(key),
    headers: { "Content-Type": "application/json", "Authorization": "DeepL-Auth-Key " + key },
    body: JSON.stringify({ text: [String(text)], target_lang: Languages.deeplTarget(target) })
  }]
}

function parse(res) {
  var data = Errors.parseJson(res.body)
  var message = data && typeof data.message === "string" ? data.message : ""
  if (res.status === 456) return Errors.make(Errors.RATE_LIMIT, "quota exceeded", 456)
  if (res.status === 400 && /target_lang|language/i.test(message))
    return Errors.make(Errors.UNSUPPORTED, message, 400)
  if (res.status !== 200) return Errors.fromStatus(res.status, message ? ("HTTP " + res.status + ": " + message) : "")
  var tr = data && Array.isArray(data.translations) ? data.translations[0] : null
  if (!tr || typeof tr.text !== "string") return Errors.make(Errors.BAD_RESPONSE, "no translations", 200)
  return { text: tr.text, detected: Languages.normalize(tr.detected_source_language) }
}
