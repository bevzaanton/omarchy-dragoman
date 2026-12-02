import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { root } from "./load.mjs"

const qmlFiles = fs.readdirSync(root).filter(f => f.endsWith(".qml")).map(f => path.join(root, f))
const catalogs = fs.readdirSync(path.join(root, "i18n")).filter(f => f.endsWith(".json"))
const en = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8"))

test("every catalog has exactly the English keys and placeholders", () => {
  for (const file of catalogs) {
    const cat = JSON.parse(fs.readFileSync(path.join(root, "i18n", file), "utf8"))
    assert.deepEqual(Object.keys(cat).sort(), Object.keys(en).sort(), file)
    for (const k of Object.keys(en)) {
      const ph = s => (String(s).match(/%\d/g) || []).sort().join()
      assert.equal(ph(cat[k]), ph(en[k]), `${file} ${k}`)
    }
  }
})

test("every key used in QML exists in en.json", () => {
  const keys = new Set()
  for (const f of qmlFiles) {
    for (const m of fs.readFileSync(f, "utf8").matchAll(/strings\.tn?\("([^"]+)"/g)) keys.add(m[1])
  }
  const err = ["auth", "rate_limit", "network", "unsupported_language", "not_configured", "bad_response"]
  for (const e of err) keys.add("err." + e)
  for (const a of ["selection", "ocr", "input", "settings"]) keys.add("hotkey." + a)
  for (const k of keys) if (!k.endsWith(".")) assert.ok(k in en, "missing key " + k)
})

// Untrusted text (network, clipboard, OCR, settings) must never reach a rich
// text sink: every Text/TextEdit/TextArea we declare is PlainText.
test("every text element declares a plain text format", () => {
  for (const f of qmlFiles) {
    const src = fs.readFileSync(f, "utf8")
    const re = /^\s*(Text|TextEdit|TextArea)\s*\{/gm
    let m
    while ((m = re.exec(src))) {
      let depth = 0, i = src.indexOf("{", m.index), end = i
      for (; end < src.length; end++) {
        if (src[end] === "{") depth++
        else if (src[end] === "}" && --depth === 0) break
      }
      const block = src.slice(i, end)
      assert.match(block, /textFormat:\s*(Text|TextEdit)\.PlainText/, `${path.basename(f)}: ${m[1]} at offset ${m.index}`)
    }
  }
})
