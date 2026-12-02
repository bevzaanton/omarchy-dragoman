import { test } from "node:test"
import assert from "node:assert/strict"
import { mod, eq } from "./load.mjs"

const L = mod("logic/Languages.js")
const S = mod("logic/Script.js")
const D = mod("logic/Direction.js")

test("normalize provider and locale spellings", () => {
  assert.equal(L.normalize("EN-US"), "en")
  assert.equal(L.normalize("uk_UA.UTF-8"), "uk")
  assert.equal(L.normalize("PT-BR"), "pt-BR")
  assert.equal(L.normalize("pt-PT"), "pt")
  assert.equal(L.normalize("zh-CN"), "zh-Hans")
  assert.equal(L.normalize("ZH-HANT"), "zh-Hant")
  assert.equal(L.normalize("iw"), "he")
  assert.equal(L.normalize("de-AT"), "de")
  assert.equal(L.normalize("xx"), "")
  assert.equal(L.normalize(null), "")
})

test("tesseract languages limited to installed data", () => {
  const installed = L.parseTesseractList('List of available languages in "/usr/share/tessdata/" (3):\neng\nosd\nukr\n')
  eq(installed, ["eng", "osd", "ukr"])
  assert.equal(L.tesseractLangs(["uk", "en"], installed), "ukr+eng")
  assert.equal(L.tesseractLangs(["de", "ja"], installed), "eng")
  assert.equal(L.tesseractLangs(["de"], ["osd", "deu"]), "deu")
  assert.equal(L.tesseractLangs(["fr"], ["osd", "ukr"]), "ukr")
})

test("ordered puts pinned first, no duplicates", () => {
  const o = L.ordered(["uk", "en", "UK"])
  eq(o.slice(0, 2), ["uk", "en"])
  assert.equal(new Set(o).size, o.length)
  assert.equal(o.length, L.LIST.length)
})

test("script hints only when certain", () => {
  assert.equal(S.guess("Привіт, як справи?"), "uk")
  assert.equal(S.guess("Привет, как дела? Это тест"), "ru")
  assert.equal(S.guess("Добрий ранок"), "")        // Cyrillic without a telling letter
  assert.equal(S.guess("Καλημέρα κόσμε"), "el")
  assert.equal(S.guess("שלום עולם"), "he")
  assert.equal(S.guess("مرحبا بالعالم"), "ar")
  assert.equal(S.guess("سلام دنیا چطوری"), "fa")
  assert.equal(S.guess("こんにちは世界"), "ja")
  assert.equal(S.guess("안녕하세요"), "ko")
  assert.equal(S.guess("你好世界"), "")             // Han alone: zh or ja
  assert.equal(S.guess("Zażółć gęślą jaźń"), "pl")
  assert.equal(S.guess("Good morning"), "")
  assert.equal(S.guess("Grüße aus Wien"), "")       // umlauts are not unique to German
  assert.equal(S.guess("Hello Привіт world tekst"), "")  // no majority script
  assert.equal(S.guess("1"), "")
})

test("direction: explicit target", () => {
  const p = D.plan({ target: "DE", mine: "uk", second: "en", text: "hi" })
  assert.equal(p.target, "de"); assert.equal(p.retryTo, "")
})

test("direction: auto with a hint in my language goes to the second", () => {
  const p = D.plan({ target: "auto", mine: "uk", second: "en", text: "Привіт, світе" })
  assert.equal(p.target, "en"); assert.equal(p.retryTo, "")
})

test("direction: auto with a foreign hint goes to mine", () => {
  const p = D.plan({ target: "auto", mine: "uk", second: "en", text: "Καλημέρα" })
  assert.equal(p.target, "uk"); assert.equal(p.retryTo, "")
})

test("direction: auto without a hint relies on provider detection", () => {
  const p = D.plan({ target: "auto", mine: "de", second: "en", text: "Guten Morgen" })
  assert.equal(p.target, "de"); assert.equal(p.retryTo, "en")
  assert.equal(D.needsRetry(p, "DE"), true)
  assert.equal(D.needsRetry(p, "en"), false)
  assert.equal(D.needsRetry(p, ""), false)
})

test("direction: regional variants count as the same language", () => {
  const p = D.plan({ target: "auto", mine: "pt-BR", second: "en", text: "Bom dia" })
  assert.equal(D.needsRetry(p, "PT"), true)
})

test("direction: nothing hardcoded — any pair works", () => {
  const p = D.plan({ target: "auto", mine: "ja", second: "fr", text: "こんにちは" })
  assert.equal(p.target, "fr")
  const q = D.plan({ target: "auto", mine: "ja", second: "fr", text: "Привіт, світе" })
  assert.equal(q.target, "ja")
})
