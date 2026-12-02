.pragma library
.import "Languages.js" as Languages
.import "Limits.js" as Limits

var PROVIDERS = ["mozhi", "deepl", "google", "openai"]
var SELECTION_SOURCES = ["copy", "primary"]
var HOTKEY_ACTIONS = ["selection", "ocr", "input", "settings"]
var DEFAULT_HOTKEYS = { selection: "SUPER + D", ocr: "SUPER + SHIFT + D", input: "SUPER + ALT + D", settings: "" }

// env: { omarchyLanguage, locale } -> a complete default config.
function defaults(env) {
  env = env || {}
  var mine = Languages.normalize(env.omarchyLanguage) || Languages.normalize(env.locale) || "en"
  var second = mine === "en" ? "es" : "en"
  return {
    version: 1,
    mine: mine,
    second: second,
    target: "auto",
    provider: "mozhi",
    fallback: { enabled: true, order: ["mozhi", "deepl", "google", "openai"] },
    mozhiInstances: ["https://mozhi.ducks.party", "https://mozhi.adminforge.de"],
    openai: { baseUrl: "https://api.openai.com/v1", model: "" },
    debounceMs: 700,
    selectionSource: "copy",
    closeAfterCopy: false,
    ocr: { languages: [], freeze: true },
    hotkeys: JSON.parse(JSON.stringify(DEFAULT_HOTKEYS)),
    hotkeyReplace: { selection: false, ocr: false, input: false, settings: false },
    recentTargets: []
  }
}

function str(v, max) {
  return typeof v === "string" ? v.slice(0, max || Limits.MAX_TEXT_FIELD) : ""
}

function clampInt(v, lo, hi, dflt) {
  var n = Math.round(Number(v))
  if (!isFinite(n)) return dflt
  return Math.max(lo, Math.min(hi, n))
}

function langOr(v, dflt) { return Languages.normalize(v) || dflt }

function providerList(v, dflt) {
  if (!Array.isArray(v)) return dflt.slice()
  var out = []
  for (var i = 0; i < v.length; i++) if (PROVIDERS.indexOf(v[i]) >= 0 && out.indexOf(v[i]) < 0) out.push(v[i])
  return out
}

// Merge untrusted JSON (the user's file) over the defaults, keeping only
// known keys with valid values.
function normalize(raw, env) {
  var d = defaults(env)
  var r = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {}
  var c = d
  c.mine = langOr(r.mine, d.mine)
  c.second = langOr(r.second, d.second)
  if (c.second === c.mine) c.second = c.mine === "en" ? "es" : "en"
  c.target = r.target === "auto" ? "auto" : langOr(r.target, "auto")
  if (PROVIDERS.indexOf(r.provider) >= 0) c.provider = r.provider
  if (r.fallback && typeof r.fallback === "object") {
    if (typeof r.fallback.enabled === "boolean") c.fallback.enabled = r.fallback.enabled
    c.fallback.order = providerList(r.fallback.order, d.fallback.order)
  }
  if (Array.isArray(r.mozhiInstances)) {
    c.mozhiInstances = r.mozhiInstances.filter(function(u) {
      return typeof u === "string" && /^https:\/\//i.test(u.trim()) && Limits.isAllowedBaseUrl(u.trim())
    }).map(function(u) { return Limits.stripTrailingSlash(u) }).slice(0, Limits.MAX_MOZHI_INSTANCES)
  }
  if (r.openai && typeof r.openai === "object") {
    var base = str(r.openai.baseUrl).trim()
    if (base && Limits.isAllowedBaseUrl(base)) c.openai.baseUrl = Limits.stripTrailingSlash(base)
    c.openai.model = str(r.openai.model, 200).trim()
  }
  c.debounceMs = clampInt(r.debounceMs, 200, 3000, d.debounceMs)
  if (SELECTION_SOURCES.indexOf(r.selectionSource) >= 0) c.selectionSource = r.selectionSource
  if (typeof r.closeAfterCopy === "boolean") c.closeAfterCopy = r.closeAfterCopy
  if (r.ocr && typeof r.ocr === "object") {
    if (Array.isArray(r.ocr.languages))
      c.ocr.languages = r.ocr.languages.map(Languages.normalize).filter(function(x, i, a) { return x && a.indexOf(x) === i }).slice(0, 8)
    if (typeof r.ocr.freeze === "boolean") c.ocr.freeze = r.ocr.freeze
  }
  if (r.hotkeys && typeof r.hotkeys === "object") {
    for (var k = 0; k < HOTKEY_ACTIONS.length; k++) {
      var a = HOTKEY_ACTIONS[k]
      if (typeof r.hotkeys[a] === "string") c.hotkeys[a] = r.hotkeys[a].slice(0, 80)
    }
  }
  if (r.hotkeyReplace && typeof r.hotkeyReplace === "object") {
    for (var h = 0; h < HOTKEY_ACTIONS.length; h++) {
      var act = HOTKEY_ACTIONS[h]
      if (typeof r.hotkeyReplace[act] === "boolean") c.hotkeyReplace[act] = r.hotkeyReplace[act]
    }
  }
  if (Array.isArray(r.recentTargets))
    c.recentTargets = r.recentTargets.map(Languages.normalize).filter(function(x, i, a) { return x && a.indexOf(x) === i }).slice(0, 5)
  return c
}

function ocrLanguages(c) {
  return c.ocr.languages.length > 0 ? c.ocr.languages : [c.mine, c.second]
}

function rememberTarget(c, code) {
  var n = Languages.normalize(code)
  if (!n) return c.recentTargets
  var list = [n].concat(c.recentTargets.filter(function(x) { return x !== n }))
  return list.slice(0, 5)
}

// ---- keys.json: { deepl: "...", openai: [{ origin, key }] } -------------

function normalizeKeys(raw) {
  var r = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {}
  var out = { deepl: str(r.deepl, 200).trim(), openai: [] }
  if (Array.isArray(r.openai)) {
    for (var i = 0; i < r.openai.length && out.openai.length < 16; i++) {
      var e = r.openai[i]
      if (!e || typeof e !== "object") continue
      var o = Limits.origin(e.origin)
      var k = str(e.key, 500).trim()
      if (o && k) out.openai.push({ origin: o, key: k })
    }
  }
  return out
}

// The key saved for exactly this base URL's origin, or "".
function keyFor(keys, baseUrl) {
  var o = Limits.origin(baseUrl)
  if (!o || !keys || !Array.isArray(keys.openai)) return ""
  for (var i = 0; i < keys.openai.length; i++) if (keys.openai[i].origin === o) return keys.openai[i].key
  return ""
}

function withOpenAIKey(keys, baseUrl, key) {
  var o = Limits.origin(baseUrl)
  var next = { deepl: keys.deepl || "", openai: (keys.openai || []).filter(function(e) { return e.origin !== o }) }
  var k = String(key || "").trim()
  if (o && k) next.openai.push({ origin: o, key: k })
  return next
}

// Provider-facing settings for one translation. The DeepL key comes from the
// keys file, else from $DEEPL_AUTH_KEY.
function providerCfg(c, keys, envDeeplKey) {
  return {
    deeplKey: (keys && keys.deepl) || String(envDeeplKey || "").trim(),
    mozhiInstances: c.mozhiInstances,
    openai: { baseUrl: c.openai.baseUrl, model: c.openai.model, key: keyFor(keys, c.openai.baseUrl) }
  }
}

// Deep copy with one change applied at a dotted path: set(c, "openai.model", "x").
function set(c, path, value) {
  var next = JSON.parse(JSON.stringify(c))
  var keys = String(path).split(".")
  var o = next
  for (var i = 0; i < keys.length - 1; i++) {
    if (!o[keys[i]] || typeof o[keys[i]] !== "object") o[keys[i]] = {}
    o = o[keys[i]]
  }
  o[keys[keys.length - 1]] = value
  return next
}

// Move a provider one step up (-1) or down (+1) in the fallback order.
function moveProvider(order, id, delta) {
  var list = order.slice()
  var i = list.indexOf(id)
  var j = i + delta
  if (i < 0 || j < 0 || j >= list.length) return list
  list[i] = list[j]
  list[j] = id
  return list
}

// Mozhi instances typed one per line or comma-separated.
function parseInstances(text) {
  return String(text || "").split(/[\s,]+/).map(function(s) { return Limits.stripTrailingSlash(s) })
    .filter(function(s, i, a) { return s && /^https:\/\//i.test(s) && Limits.isAllowedBaseUrl(s) && a.indexOf(s) === i })
    .slice(0, Limits.MAX_MOZHI_INSTANCES)
}
