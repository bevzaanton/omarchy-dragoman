.pragma library

// Language table shared by the UI, the providers and OCR. Codes are BCP-47
// style ("uk", "pt-BR", "zh-Hans"); every provider maps them to its own.
//
// Fields: code, name (English), native, deepl (target code or ""), deeplSource
// (source code or ""), tess (tesseract traineddata or "").
var LIST = [
  { code: "ar", name: "Arabic", native: "العربية", deepl: "AR", tess: "ara" },
  { code: "bg", name: "Bulgarian", native: "Български", deepl: "BG", tess: "bul" },
  { code: "ca", name: "Catalan", native: "Català", deepl: "", tess: "cat" },
  { code: "cs", name: "Czech", native: "Čeština", deepl: "CS", tess: "ces" },
  { code: "da", name: "Danish", native: "Dansk", deepl: "DA", tess: "dan" },
  { code: "de", name: "German", native: "Deutsch", deepl: "DE", tess: "deu" },
  { code: "el", name: "Greek", native: "Ελληνικά", deepl: "EL", tess: "ell" },
  { code: "en", name: "English", native: "English", deepl: "EN-US", tess: "eng" },
  { code: "es", name: "Spanish", native: "Español", deepl: "ES", tess: "spa" },
  { code: "et", name: "Estonian", native: "Eesti", deepl: "ET", tess: "est" },
  { code: "fa", name: "Persian", native: "فارسی", deepl: "", tess: "fas" },
  { code: "fi", name: "Finnish", native: "Suomi", deepl: "FI", tess: "fin" },
  { code: "fr", name: "French", native: "Français", deepl: "FR", tess: "fra" },
  { code: "he", name: "Hebrew", native: "עברית", deepl: "HE", tess: "heb" },
  { code: "hi", name: "Hindi", native: "हिन्दी", deepl: "", tess: "hin" },
  { code: "hr", name: "Croatian", native: "Hrvatski", deepl: "", tess: "hrv" },
  { code: "hu", name: "Hungarian", native: "Magyar", deepl: "HU", tess: "hun" },
  { code: "id", name: "Indonesian", native: "Bahasa Indonesia", deepl: "ID", tess: "ind" },
  { code: "it", name: "Italian", native: "Italiano", deepl: "IT", tess: "ita" },
  { code: "ja", name: "Japanese", native: "日本語", deepl: "JA", tess: "jpn" },
  { code: "ka", name: "Georgian", native: "ქართული", deepl: "", tess: "kat" },
  { code: "ko", name: "Korean", native: "한국어", deepl: "KO", tess: "kor" },
  { code: "lt", name: "Lithuanian", native: "Lietuvių", deepl: "LT", tess: "lit" },
  { code: "lv", name: "Latvian", native: "Latviešu", deepl: "LV", tess: "lav" },
  { code: "nb", name: "Norwegian", native: "Norsk bokmål", deepl: "NB", tess: "nor" },
  { code: "nl", name: "Dutch", native: "Nederlands", deepl: "NL", tess: "nld" },
  { code: "pl", name: "Polish", native: "Polski", deepl: "PL", tess: "pol" },
  { code: "pt", name: "Portuguese", native: "Português", deepl: "PT-PT", tess: "por" },
  { code: "pt-BR", name: "Portuguese (Brazil)", native: "Português (Brasil)", deepl: "PT-BR", tess: "por" },
  { code: "ro", name: "Romanian", native: "Română", deepl: "RO", tess: "ron" },
  { code: "ru", name: "Russian", native: "Русский", deepl: "RU", tess: "rus" },
  { code: "sk", name: "Slovak", native: "Slovenčina", deepl: "SK", tess: "slk" },
  { code: "sl", name: "Slovenian", native: "Slovenščina", deepl: "SL", tess: "slv" },
  { code: "sr", name: "Serbian", native: "Српски", deepl: "", tess: "srp" },
  { code: "sv", name: "Swedish", native: "Svenska", deepl: "SV", tess: "swe" },
  { code: "th", name: "Thai", native: "ไทย", deepl: "TH", tess: "tha" },
  { code: "tr", name: "Turkish", native: "Türkçe", deepl: "TR", tess: "tur" },
  { code: "uk", name: "Ukrainian", native: "Українська", deepl: "UK", tess: "ukr" },
  { code: "vi", name: "Vietnamese", native: "Tiếng Việt", deepl: "VI", tess: "vie" },
  { code: "zh-Hans", name: "Chinese (Simplified)", native: "简体中文", deepl: "ZH-HANS", tess: "chi_sim" },
  { code: "zh-Hant", name: "Chinese (Traditional)", native: "繁體中文", deepl: "ZH-HANT", tess: "chi_tra" }
]

var _byCode = null
function _index() {
  if (_byCode) return _byCode
  _byCode = {}
  for (var i = 0; i < LIST.length; i++) _byCode[LIST[i].code.toLowerCase()] = LIST[i]
  return _byCode
}

// Aliases providers and locales use for the same language.
var ALIASES = {
  "iw": "he", "no": "nb", "nn": "nb", "zh": "zh-Hans", "zh-cn": "zh-Hans", "zh-sg": "zh-Hans",
  "zh-tw": "zh-Hant", "zh-hk": "zh-Hant", "zh-hans": "zh-Hans", "zh-hant": "zh-Hant",
  "en-us": "en", "en-gb": "en", "pt-pt": "pt", "pt-br": "pt-BR", "ua": "uk"
}

// Any provider/locale spelling ("EN-US", "uk_UA.UTF-8", "zh-CN", "iw") to a
// table code, or "" when unknown.
function normalize(raw) {
  var s = String(raw === undefined || raw === null ? "" : raw).trim()
  if (!s) return ""
  s = s.split(".")[0].split("@")[0].replace(/_/g, "-").toLowerCase()
  if (ALIASES[s]) return ALIASES[s]
  var idx = _index()
  if (idx[s]) return idx[s].code
  var base = s.split("-")[0]
  if (ALIASES[base]) return ALIASES[base]
  if (idx[base]) return idx[base].code
  return ""
}

function get(code) {
  return _index()[String(code || "").toLowerCase()] || null
}

function isKnown(code) { return get(code) !== null }

function nativeName(code) {
  var l = get(code)
  return l ? l.native : String(code || "")
}

// Name to show in a UI running in `uiLanguage`: the English name in an
// English UI, the language's own name otherwise.
function displayName(code, uiLanguage) {
  var l = get(code)
  if (!l) return String(code || "")
  return !uiLanguage || normalize(uiLanguage) === "en" ? l.name : l.native
}

function deeplTarget(code) {
  var l = get(code)
  return l ? l.deepl : ""
}

function tesseractCode(code) {
  var l = get(code)
  return l ? l.tess : ""
}

// Tesseract "-l" value for a set of languages, restricted to installed data.
// Falls back to eng (or the first installed language) so OCR still runs.
function tesseractLangs(codes, installed) {
  var have = {}
  for (var i = 0; i < (installed || []).length; i++) have[installed[i]] = true
  var out = []
  for (var j = 0; j < (codes || []).length; j++) {
    var t = tesseractCode(codes[j])
    if (t && have[t] && out.indexOf(t) < 0) out.push(t)
  }
  if (out.length === 0) {
    if (have["eng"]) out.push("eng")
    else {
      for (var k = 0; k < (installed || []).length; k++) {
        if (installed[k] !== "osd") { out.push(installed[k]); break }
      }
    }
  }
  return out.join("+")
}

// Parse `tesseract --list-langs` output.
function parseTesseractList(output) {
  var lines = String(output || "").split("\n")
  var out = []
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i].trim()
    if (!l || l.indexOf(" ") >= 0 || l.indexOf(":") >= 0) continue
    if (/^[A-Za-z_]{2,16}$/.test(l)) out.push(l)
  }
  return out
}

// Codes for a dropdown: pinned codes first (in order, deduplicated), then the
// rest sorted by English name.
function ordered(pinned) {
  var out = []
  var seen = {}
  for (var i = 0; i < (pinned || []).length; i++) {
    var c = normalize(pinned[i])
    if (c && !seen[c]) { seen[c] = true; out.push(c) }
  }
  var rest = LIST.filter(function(l) { return !seen[l.code] })
  rest.sort(function(a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0 })
  for (var j = 0; j < rest.length; j++) out.push(rest[j].code)
  return out
}
