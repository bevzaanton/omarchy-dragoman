import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import { mod, root } from "./load.mjs"

const S = mod("logic/Status.js")
const en = JSON.parse(fs.readFileSync(root + "/i18n/en.json", "utf8"))
// Minimal stand-in for QML's String.prototype.arg.
const t = key => {
  const s = new String(en[key] ?? key)
  let n = 0
  const wrap = str => Object.assign(new String(str), { arg(v) { n++; return wrap(String(str).replace("%" + n, v)) } })
  n = 0
  return wrap(String(s))
}

test("plain success shows provider and source language", () => {
  assert.equal(String(S.line({ ok: true, provider: "deepl", detected: "en", attempts: [] }, "deepl", t)), "DeepL · from English")
})

test("fallback names the failed provider and the one that translated", () => {
  const r = { ok: true, provider: "mozhi", detected: "en", attempts: [{ provider: "google", type: "rate_limit", status: 429 }] }
  assert.equal(String(S.line(r, "google", t)), "Google: rate limited (429) · translated by DuckDuckGo · from English")
})

test("total failure", () => {
  const r = { ok: false, attempts: [{ provider: "deepl", type: "not_configured", status: 0 }, { provider: "google", type: "network", status: 0 }] }
  assert.equal(String(S.line(r, "deepl", t)), "DeepL: no API key · Google: unreachable · Translation failed")
})

test("LLM shows the model", () => {
  assert.equal(String(S.line({ ok: true, provider: "openai", detected: "", attempts: [] }, "openai", t, "qwen3")), "LLM · qwen3")
})

test("status names the detected language in the UI language", () => {
  const r = { ok: true, provider: "mozhi", detected: "de", attempts: [] }
  assert.equal(String(S.line(r, "mozhi", t, "", "en")), "DuckDuckGo · from German")
  assert.equal(String(S.line(r, "mozhi", t, "", "uk")), "DuckDuckGo · from Deutsch")
})
