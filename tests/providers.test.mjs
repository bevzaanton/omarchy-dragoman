import { test } from "node:test"
import assert from "node:assert/strict"
import { mod, eq } from "./load.mjs"

const DeepL = mod("providers/DeepL.js")
const Google = mod("providers/Google.js")
const Mozhi = mod("providers/Mozhi.js")
const OpenAI = mod("providers/OpenAI.js")

const ok = body => ({ status: 200, body: JSON.stringify(body) })

test("DeepL endpoint by key suffix and request shape", () => {
  const [free] = DeepL.requests("hi", "en", { deeplKey: "abc:fx" })
  assert.equal(free.url, "https://api-free.deepl.com/v2/translate")
  assert.equal(free.headers.Authorization, "DeepL-Auth-Key abc:fx")
  eq(JSON.parse(free.body), { text: ["hi"], target_lang: "EN-US" })
  assert.equal(DeepL.requests("hi", "uk", { deeplKey: "pro" })[0].url, "https://api.deepl.com/v2/translate")
  assert.equal(DeepL.isConfigured({ deeplKey: "" }), false)
  assert.equal(DeepL.supports("hi"), false)
  assert.equal(DeepL.supports("zh-Hant"), true)
})

test("DeepL responses and errors", () => {
  const r = DeepL.parse(ok({ translations: [{ text: "привіт", detected_source_language: "EN" }] }))
  assert.equal(r.text, "привіт"); assert.equal(r.detected, "en")
  assert.equal(DeepL.parse({ status: 403, body: '{"message":"Forbidden"}' }).type, "auth")
  assert.equal(DeepL.parse({ status: 456, body: "" }).type, "rate_limit")
  assert.equal(DeepL.parse({ status: 429, body: "" }).type, "rate_limit")
  assert.equal(DeepL.parse({ status: 400, body: '{"message":"Value for \'target_lang\' not supported."}' }).type, "unsupported_language")
  assert.equal(DeepL.parse({ status: 503, body: "" }).type, "network")
  assert.equal(DeepL.parse({ status: 0, body: "" }).type, "network")
  assert.equal(DeepL.parse(ok({ translations: [] })).type, "bad_response")
  assert.equal(DeepL.parse({ status: 200, body: "<html>" }).type, "bad_response")
})

test("Google request: code mapping, GET for short text and POST for long", () => {
  const [g] = Google.requests("good morning", "zh-Hans")
  assert.equal(g.method, "GET")
  assert.match(g.url, /tl=zh-CN/)
  assert.match(g.url, /q=good%20morning/)
  const [p] = Google.requests("я".repeat(2000), "en")
  assert.equal(p.method, "POST")
  assert.ok(p.body.startsWith("q="))
  assert.doesNotMatch(p.url, /[?&]q=/)
})

test("Google responses: segments, detection, 429 and the Sorry page", () => {
  const body = [[["Доброго ранку. ", "Good morning. "], ["Як справи?", "How are you?"]], null, "en"]
  const r = Google.parse(ok(body))
  assert.equal(r.text, "Доброго ранку. Як справи?"); assert.equal(r.detected, "en")
  assert.equal(Google.parse({ status: 429, body: "<html><title>Sorry...</title>" }).type, "rate_limit")
  assert.equal(Google.parse({ status: 200, body: "<html><head><title>Sorry...</title>" }).type, "rate_limit")
  assert.equal(Google.parse({ status: 200, body: "{}" }).type, "bad_response")
})

test("Mozhi: one request per valid https instance", () => {
  const reqs = Mozhi.requests("hi there", "uk", { mozhiInstances: ["https://a.example/", "http://b.example", "https://a.example", "javascript:alert(1)"] })
  assert.equal(reqs.length, 1)
  assert.equal(reqs[0].url, "https://a.example/api/translate?engine=duckduckgo&from=auto&to=uk&text=hi%20there")
  assert.equal(reqs[0].label, "a.example")
  assert.equal(Mozhi.isConfigured({ mozhiInstances: [] }), false)
  assert.equal(Mozhi.requests("x", "en", {}).length, 2)  // defaults
})

test("Mozhi responses", () => {
  const r = Mozhi.parse(ok({ engine: "duckduckgo", detected: "en", "translated-text": "доброго ранку" }))
  assert.equal(r.text, "доброго ранку"); assert.equal(r.detected, "en")
  assert.equal(Mozhi.parse(ok({ "translated-text": "" })).type, "bad_response")
  assert.equal(Mozhi.parse({ status: 502, body: "" }).type, "network")
})

test("OpenAI-compatible: request, key only when given, auto rule in prompt", () => {
  const cfg = { openai: { baseUrl: "http://localhost:11434/v1/", model: "qwen3", key: "" } }
  assert.equal(OpenAI.isConfigured(cfg), true)
  const [r] = OpenAI.requests("Guten Morgen", "uk", cfg, { retryTo: "en", mine: "uk" })
  assert.equal(r.url, "http://localhost:11434/v1/chat/completions")
  assert.equal(r.headers.Authorization, undefined)
  const body = JSON.parse(r.body)
  assert.equal(body.model, "qwen3")
  assert.match(body.messages[0].content, /into Ukrainian/)
  assert.match(body.messages[0].content, /already in Ukrainian, translate it into English/)
  assert.equal(body.messages[1].content, "Guten Morgen")
  const [k] = OpenAI.requests("x", "en", { openai: { baseUrl: "https://api.openai.com/v1", model: "m", key: "sk-1" } }, null)
  assert.equal(k.headers.Authorization, "Bearer sk-1")
  assert.doesNotMatch(JSON.parse(k.body).messages[0].content, /already in/)
})

test("OpenAI-compatible: rejects insecure remote base URLs", () => {
  assert.equal(OpenAI.isConfigured({ openai: { baseUrl: "http://evil.example/v1", model: "m" } }), false)
  assert.equal(OpenAI.isConfigured({ openai: { baseUrl: "https://x.example/v1", model: "" } }), false)
})

test("OpenAI-compatible responses", () => {
  const r = OpenAI.parse(ok({ choices: [{ message: { content: "<think>hmm</think>\nДоброго ранку" } }] }))
  assert.equal(r.text, "Доброго ранку")
  assert.equal(OpenAI.parse({ status: 401, body: '{"error":{"message":"bad key"}}' }).type, "auth")
  assert.equal(OpenAI.parse({ status: 404, body: '{"error":"model not found"}' }).type, "bad_response")
  assert.equal(OpenAI.parse({ status: 429, body: "" }).type, "rate_limit")
  assert.equal(OpenAI.parse(ok({ choices: [] })).type, "bad_response")
})
