.pragma library

// Cheap, local language hints from the writing system. Returns a language code
// only when the script (or a letter unique to one language) makes it certain;
// otherwise "" and the provider's own detection decides.

var SCRIPTS = [
  { id: "cyrillic", re: /[Ѐ-ӿ]/ },
  { id: "greek", re: /[Ͱ-Ͽ]/ },
  { id: "hebrew", re: /[֐-׿]/ },
  { id: "arabic", re: /[؀-ۿݐ-ݿ]/ },
  { id: "devanagari", re: /[ऀ-ॿ]/ },
  { id: "thai", re: /[฀-๿]/ },
  { id: "georgian", re: /[Ⴀ-ჿ]/ },
  { id: "hangul", re: /[가-힯ᄀ-ᇿ㄰-㆏]/ },
  { id: "kana", re: /[぀-ヿ]/ },
  { id: "han", re: /[一-鿿㐀-䶿]/ },
  { id: "latin", re: /[A-Za-zÀ-ɏ]/ }
]

function counts(text) {
  var out = { total: 0 }
  var s = String(text || "")
  for (var i = 0; i < s.length; i++) {
    var ch = s.charAt(i)
    for (var j = 0; j < SCRIPTS.length; j++) {
      if (SCRIPTS[j].re.test(ch)) {
        out[SCRIPTS[j].id] = (out[SCRIPTS[j].id] || 0) + 1
        out.total++
        break
      }
    }
  }
  return out
}

function dominant(c) {
  var best = "", n = 0
  for (var k in c) {
    if (k !== "total" && c[k] > n) { best = k; n = c[k] }
  }
  return n * 2 > c.total ? best : ""
}

function guess(text) {
  var s = String(text || "")
  var c = counts(s)
  if (c.total < 2) return ""
  var d = dominant(c)
  switch (d) {
  case "greek": return "el"
  case "hebrew": return "he"
  case "arabic": return /[پچژگی]/.test(s) ? "fa" : "ar"
  case "devanagari": return "hi"
  case "thai": return "th"
  case "georgian": return "ka"
  case "hangul": return "ko"
  case "kana": return "ja"
  case "han": return (c.kana || 0) > 0 ? "ja" : ""
  case "cyrillic":
    var uk = /[єіїґЄІЇҐ]/.test(s)
    var ru = /[ыэъёЫЭЪЁ]/.test(s)
    if (uk && !ru) return "uk"
    if (ru && !uk) return "ru"
    return ""
  case "latin":
    if (/[ąęłńśźżĄĘŁŃŚŹŻ]/.test(s) && /[łŁąĄęĘ]/.test(s)) return "pl"
    return ""
  }
  return ""
}
