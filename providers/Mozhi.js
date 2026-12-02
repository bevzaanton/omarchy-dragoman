.pragma library
.import "../logic/Errors.js" as Errors
.import "../logic/Languages.js" as Languages
.import "../logic/Limits.js" as Limits

// DuckDuckGo's translator through public Mozhi instances; no key. Each
// configured instance is one alternative, tried in order.
var id = "mozhi"
var label = "DuckDuckGo (Mozhi)"
var unstable = false
var needsKey = false

var DEFAULT_INSTANCES = ["https://mozhi.ducks.party", "https://mozhi.adminforge.de"]

function instances(cfg) {
  var list = (cfg && Array.isArray(cfg.mozhiInstances)) ? cfg.mozhiInstances : DEFAULT_INSTANCES
  var out = []
  for (var i = 0; i < list.length && out.length < Limits.MAX_MOZHI_INSTANCES; i++) {
    var u = Limits.stripTrailingSlash(list[i])
    if (/^https:\/\//i.test(u) && Limits.isAllowedBaseUrl(u) && out.indexOf(u) < 0) out.push(u)
  }
  return out
}

function code(target) {
  var c = Languages.normalize(target)
  if (c === "pt-BR") return "pt"
  return c
}

function isConfigured(cfg) { return instances(cfg).length > 0 }
function supports(target) { return !!Languages.normalize(target) }

function requests(text, target, cfg) {
  return instances(cfg).map(function(base) {
    return {
      method: "GET", headers: {},
      url: base + "/api/translate?engine=duckduckgo&from=auto&to=" + encodeURIComponent(code(target))
        + "&text=" + encodeURIComponent(String(text)),
      label: base.replace(/^https:\/\//, "")
    }
  })
}

function parse(res) {
  if (res.status !== 200) return Errors.fromStatus(res.status)
  var data = Errors.parseJson(res.body)
  if (!data || typeof data["translated-text"] !== "string" || !data["translated-text"])
    return Errors.make(Errors.BAD_RESPONSE, "no translated-text", 200)
  return { text: data["translated-text"], detected: Languages.normalize(data.detected) }
}
