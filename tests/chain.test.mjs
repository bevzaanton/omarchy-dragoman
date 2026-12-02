import { test } from "node:test"
import assert from "node:assert/strict"
import { mod, eq } from "./load.mjs"

const Chain = mod("logic/Chain.js")
const Direction = mod("logic/Direction.js")
const providers = {
  deepl: mod("providers/DeepL.js"),
  google: mod("providers/Google.js"),
  mozhi: mod("providers/Mozhi.js"),
  openai: mod("providers/OpenAI.js")
}
const known = Object.keys(providers)

// Fake network: route by URL substring to a canned response.
function fakeNet(routes, log = []) {
  return (req, cb) => {
    log.push(req)
    for (const [needle, res] of routes) {
      if (req.url.includes(needle)) return cb(typeof res === "function" ? res(req) : res)
    }
    cb({ status: 0, body: "", error: "unreachable" })
  }
}
const json = (status, body) => ({ status, body: JSON.stringify(body) })
const deeplOk = (text, src) => json(200, { translations: [{ text, detected_source_language: src }] })
const mozhiOk = (text, src) => json(200, { detected: src, "translated-text": text })

function runChain(opts) {
  return new Promise(resolve => Chain.run({
    text: opts.text ?? "Good morning",
    plan: Direction.plan({ target: opts.target ?? "auto", mine: opts.mine ?? "uk", second: opts.second ?? "en", text: opts.text ?? "Good morning" }),
    order: opts.order ?? Chain.buildOrder("deepl", ["deepl", "google", "mozhi"], true, known),
    providers,
    cfg: { deeplKey: "k:fx", mozhiInstances: ["https://m1.example", "https://m2.example"], openai: { baseUrl: "", model: "" }, ...(opts.cfg || {}) }
  }, opts.net, resolve))
}

test("buildOrder: active first, fallback deduplicated, can be disabled", () => {
  eq(Chain.buildOrder("google", ["deepl", "google", "mozhi"], true, known), ["google", "deepl", "mozhi"])
  eq(Chain.buildOrder("google", ["deepl", "mozhi"], false, known), ["google"])
  eq(Chain.buildOrder("yandex", ["bogus"], true, known), ["deepl"])
})

test("first provider succeeds", async () => {
  const r = await runChain({ net: fakeNet([["deepl", deeplOk("Доброго ранку", "EN")]]) })
  assert.equal(r.ok, true); assert.equal(r.provider, "deepl"); assert.equal(r.text, "Доброго ранку")
  assert.equal(r.attempts.length, 0)
})

test("falls back on rate limit and reports why", async () => {
  const r = await runChain({
    order: ["google", "mozhi"],
    net: fakeNet([["googleapis", { status: 429, body: "<html>Sorry</html>" }], ["m1.example", mozhiOk("Доброго ранку", "en")]])
  })
  assert.equal(r.ok, true); assert.equal(r.provider, "mozhi"); assert.equal(r.via, "m1.example")
  const f = Chain.visibleFailures(r, "google")
  assert.equal(f.length, 1); assert.equal(f[0].provider, "google"); assert.equal(f[0].type, "rate_limit")
})

test("Mozhi tries the next instance before giving up on the provider", async () => {
  const r = await runChain({
    order: ["mozhi"],
    net: fakeNet([["m1.example", { status: 502, body: "" }], ["m2.example", mozhiOk("ok", "en")]])
  })
  assert.equal(r.ok, true); assert.equal(r.via, "m2.example")
})

test("auth error falls back; missing key on a fallback is silent", async () => {
  const r = await runChain({
    net: fakeNet([["deepl", json(403, { message: "Forbidden" })], ["googleapis", json(200, [[["Доброго ранку", "Good morning"]], null, "en"])]])
  })
  assert.equal(r.provider, "google")
  assert.equal(Chain.visibleFailures(r, "deepl")[0].type, "auth")
  const s = await runChain({ cfg: { deeplKey: "" }, order: ["google", "deepl", "mozhi"], net: fakeNet([["googleapis", { status: 429, body: "" }], ["m1", mozhiOk("x", "en")]]) })
  eq(Chain.visibleFailures(s, "google").map(a => a.provider), ["google"])
})

test("missing key on the active provider is shown", async () => {
  const r = await runChain({ cfg: { deeplKey: "" }, net: fakeNet([["googleapis", json(200, [[["x", "y"]], null, "en"])]]) })
  assert.equal(r.provider, "google")
  assert.equal(Chain.visibleFailures(r, "deepl")[0].type, "not_configured")
})

test("unsupported target skips DeepL without a request", async () => {
  const log = []
  const r = await runChain({ target: "hi", net: fakeNet([["googleapis", json(200, [[["नमस्ते", "hello"]], null, "en"])]], log) })
  assert.equal(r.provider, "google")
  assert.equal(log.some(q => q.url.includes("deepl")), false)
  assert.equal(r.attempts[0].type, "unsupported_language")
})

test("fallback disabled: one provider only", async () => {
  const r = await runChain({ order: Chain.buildOrder("deepl", ["deepl", "google"], false, known), net: fakeNet([["deepl", { status: 429, body: "" }]]) })
  assert.equal(r.ok, false); assert.equal(r.attempts.length, 1)
})

test("auto: source already in my language → retranslate into the second", async () => {
  const log = []
  const r = await runChain({
    text: "Добрий ранок",  // no telling letter, so the provider decides
    net: fakeNet([["deepl", req => JSON.parse(req.body).target_lang === "UK" ? deeplOk("Добрий ранок", "UK") : deeplOk("Good morning", "UK")]], log)
  })
  assert.equal(r.text, "Good morning"); assert.equal(r.target, "en")
  assert.equal(log.length, 2)
})

test("auto: local hint avoids the second request", async () => {
  const log = []
  const r = await runChain({ text: "Привіт, як справи?", net: fakeNet([["deepl", deeplOk("Hi, how are you?", "UK")]], log) })
  assert.equal(log.length, 1); assert.equal(r.target, "en")
  assert.equal(JSON.parse(log[0].body).target_lang, "EN-US")
})

test("empty text never hits the network", async () => {
  const log = []
  const r = await runChain({ text: "   ", net: fakeNet([], log) })
  assert.equal(r.ok, false); assert.equal(r.empty, true); assert.equal(log.length, 0)
})

test("all providers fail", async () => {
  const r = await runChain({ net: fakeNet([]) })
  assert.equal(r.ok, false)
  eq(r.attempts.map(a => a.provider), ["deepl", "google", "mozhi", "mozhi"])
})
