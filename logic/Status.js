.pragma library
.import "Languages.js" as Languages
.import "Chain.js" as Chain

var NAMES = { deepl: "DeepL", google: "Google", mozhi: "DuckDuckGo", openai: "LLM" }

function providerName(id, model) {
  if (id === "openai" && model) return "LLM · " + model
  return NAMES[id] || String(id)
}

// One status line for a finished translation.
//   t(key) returns a catalog string with %1.. placeholders.
//   Result shapes come from Chain.run; uiLanguage picks how languages are named.
function line(result, activeId, t, model, uiLanguage) {
  var parts = []
  var failures = Chain.visibleFailures(result, activeId)
  for (var i = 0; i < failures.length; i++) {
    var f = failures[i]
    var reason = t("err." + f.type)
    var name = providerName(f.provider, model)
    parts.push(f.status ? t("status.failureCode").arg(name).arg(reason).arg(f.status)
                        : t("status.failure").arg(name).arg(reason))
  }
  if (!result.ok) {
    parts.push(t("status.allFailed"))
    return parts.join(" · ")
  }
  var who = providerName(result.provider, model)
  var main = failures.length > 0 ? t("status.translatedBy").arg(who) : who
  if (result.detected) main += " · " + t("status.from").arg(Languages.displayName(result.detected, uiLanguage))
  parts.push(main)
  return parts.join(" · ")
}
