import { test } from "node:test"
import assert from "node:assert/strict"
import { mod, eq } from "./load.mjs"

const C = mod("logic/Config.js")
const Limits = mod("logic/Limits.js")

test("defaults follow the Omarchy language, then the locale", () => {
  assert.equal(C.defaults({ omarchyLanguage: "da" }).mine, "da")
  assert.equal(C.defaults({ locale: "uk_UA.UTF-8" }).mine, "uk")
  const en = C.defaults({})
  assert.equal(en.mine, "en"); assert.notEqual(en.second, "en")
})

test("normalize drops junk and keeps valid values", () => {
  const c = C.normalize({
    mine: "UK", second: "uk", provider: "yandex", target: "DE",
    fallback: { enabled: false, order: ["mozhi", "yandex", "mozhi", "google"] },
    mozhiInstances: ["https://ok.example/", "http://plain.example", 42],
    openai: { baseUrl: "http://evil.example", model: " llama3 " },
    debounceMs: 5, selectionSource: "primary", ocr: { languages: ["de", "xx", "de"], freeze: false },
    hotkeys: { selection: "SUPER + T", bogus: "x" }, extra: true
  }, {})
  assert.equal(c.mine, "uk"); assert.equal(c.second, "en")
  assert.equal(c.provider, "deepl"); assert.equal(c.target, "de")
  assert.equal(c.fallback.enabled, false)
  eq(c.fallback.order, ["mozhi", "google"])
  eq(c.mozhiInstances, ["https://ok.example"])
  assert.equal(c.openai.baseUrl, "https://api.openai.com/v1"); assert.equal(c.openai.model, "llama3")
  assert.equal(c.debounceMs, 200); assert.equal(c.selectionSource, "primary")
  eq(c.ocr.languages, ["de"]); assert.equal(c.ocr.freeze, false)
  assert.equal(c.hotkeys.selection, "SUPER + T"); assert.equal(c.hotkeys.ocr, "SUPER + SHIFT + D")
  assert.equal(c.extra, undefined)
  eq(C.ocrLanguages(C.normalize({ mine: "uk", second: "en" })), ["uk", "en"])
})

test("normalize survives garbage input", () => {
  for (const raw of [null, undefined, 3, "x", [], { fallback: 1, openai: "x", ocr: [] }])
    assert.equal(C.normalize(raw, {}).provider, "deepl")
})

test("LLM keys are bound to their origin", () => {
  let keys = C.normalizeKeys({ deepl: " d:fx ", openai: [{ origin: "https://api.openai.com/v1", key: "sk-1" }, { origin: "nope", key: "x" }] })
  assert.equal(keys.deepl, "d:fx")
  assert.equal(keys.openai.length, 1)
  assert.equal(C.keyFor(keys, "https://api.openai.com/v1"), "sk-1")
  assert.equal(C.keyFor(keys, "https://API.openai.com/other"), "sk-1")
  assert.equal(C.keyFor(keys, "https://api.openai.com.evil.example/v1"), "")
  assert.equal(C.keyFor(keys, "http://api.openai.com/v1"), "")
  keys = C.withOpenAIKey(keys, "http://localhost:11434/v1", "local")
  assert.equal(C.keyFor(keys, "http://localhost:11434"), "local")
  assert.equal(C.keyFor(keys, "http://localhost:8080"), "")
  const cfg = C.providerCfg(C.normalize({ openai: { baseUrl: "https://other.example/v1", model: "m" } }), keys, "")
  assert.equal(cfg.openai.key, "")
  assert.equal(cfg.deeplKey, "d:fx")
  assert.equal(C.providerCfg(C.normalize({}), { deepl: "", openai: [] }, " env:fx ").deeplKey, "env:fx")
})

test("allowed base URLs", () => {
  assert.equal(Limits.isAllowedBaseUrl("https://api.example.com/v1"), true)
  assert.equal(Limits.isAllowedBaseUrl("http://localhost:11434/v1"), true)
  assert.equal(Limits.isAllowedBaseUrl("http://127.0.0.1:1234"), true)
  assert.equal(Limits.isAllowedBaseUrl("http://192.168.1.5/v1"), false)
  assert.equal(Limits.isAllowedBaseUrl("https://user:pw@host/"), false)
  assert.equal(Limits.isAllowedBaseUrl("file:///etc/passwd"), false)
  assert.equal(Limits.isAllowedBaseUrl("https://a b"), false)
})

test("recent targets", () => {
  const c = C.normalize({ recentTargets: ["de", "fr"] })
  eq(C.rememberTarget(c, "FR"), ["fr", "de"])
})

test("settings helpers", () => {
  const c = C.normalize({ hotkeyReplace: { selection: true, bogus: true } })
  assert.equal(c.hotkeyReplace.selection, true); assert.equal(c.hotkeyReplace.bogus, undefined)
  const d = C.set(c, "openai.model", "m")
  assert.equal(d.openai.model, "m"); assert.equal(c.openai.model, "")
  eq(C.moveProvider(["a", "b", "c"], "c", -1), ["a", "c", "b"])
  eq(C.moveProvider(["a", "b"], "a", -1), ["a", "b"])
  eq(C.parseInstances("https://a.example/, http://b.example\nhttps://a.example  https://c.example"), ["https://a.example", "https://c.example"])
})
