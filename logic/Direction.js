.pragma library
.import "Languages.js" as Languages
.import "Script.js" as Script

function base(code) { return String(code || "").split("-")[0].toLowerCase() }

function sameLanguage(a, b) {
  var na = Languages.normalize(a), nb = Languages.normalize(b)
  if (!na || !nb) return false
  return na === nb || base(na) === base(nb)
}

// Decide the target language for one translation.
//   opts.target  "auto" or a language code
//   opts.mine    the user's language, opts.second the other one of the pair
// Result: { target, retryTo, hint }. When retryTo is set, the caller translates
// into `target` and, if the provider reports the source was already `mine`,
// translates again into `retryTo`.
function plan(opts) {
  var mine = Languages.normalize(opts.mine) || "en"
  var second = Languages.normalize(opts.second) || (base(mine) === "en" ? "de" : "en")
  var requested = String(opts.target || "auto")
  if (requested !== "auto") {
    return { target: Languages.normalize(requested) || requested, retryTo: "", hint: "", mine: mine }
  }
  var hint = Script.guess(opts.text)
  if (hint && sameLanguage(hint, mine)) return { target: second, retryTo: "", hint: hint, mine: mine }
  if (hint) return { target: mine, retryTo: "", hint: hint, mine: mine }
  return { target: mine, retryTo: second, hint: "", mine: mine }
}

function needsRetry(p, detected) {
  return !!(p && p.retryTo && detected && sameLanguage(detected, p.mine))
}
